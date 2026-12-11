import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { invalidateJobCaches } from "@/lib/redis";
import { AiNotConfiguredError, isAiConfigured, runMatch } from "@/lib/ai-match";
import { limitAiRequests } from "@/lib/rate-limit";
import type { Prisma } from "@prisma/client";

type RouteParams = { params: Promise<{ id: string }> };

const MATCH_SELECT = {
  overallScore: true,
  overallLabel: true,
  skillsScore: true,
  experienceScore: true,
  educationScore: true,
  narrative: true,
  scoringBreakdown: true,
  updatedAt: true,
} satisfies Prisma.AIMatchScoreSelect;

const PROFILE_SELECT = {
  fullName: true,
  currentTitle: true,
  summary: true,
  skills: true,
  experienceYears: true,
  parsedData: true,
  experience: {
    select: { title: true, company: true, description: true, skills: true, isCurrent: true },
    orderBy: { startDate: "desc" },
    take: 8,
  },
  education: { select: { institution: true, degree: true, field: true }, take: 5 },
} satisfies Prisma.CandidateSelect;

type CandidateProfile = Prisma.CandidateGetPayload<{ select: typeof PROFILE_SELECT }>;

/** Plain text the AI reads. Structured fields first, then the parsed CV. */
function buildProfile(candidate: CandidateProfile | null, guestParsed: Prisma.JsonValue | null, coverLetter: string | null): string {
  const lines: string[] = [];
  if (candidate) {
    if (candidate.currentTitle) lines.push(`Current title: ${candidate.currentTitle}`);
    if (candidate.experienceYears != null) lines.push(`Years of experience: ${candidate.experienceYears}`);
    if (candidate.skills.length) lines.push(`Skills: ${candidate.skills.join(", ")}`);
    if (candidate.summary) lines.push(`Summary: ${candidate.summary}`);
    for (const e of candidate.experience) {
      lines.push(`Role: ${e.title} at ${e.company}${e.isCurrent ? " (current)" : ""}${e.description ? `. ${e.description}` : ""}`);
    }
    for (const ed of candidate.education) {
      lines.push(`Education: ${[ed.degree, ed.field, ed.institution].filter(Boolean).join(", ")}`);
    }
  }
  const parsed = candidate?.parsedData ?? guestParsed;
  if (parsed) lines.push(`Parsed CV:\n${JSON.stringify(parsed)}`);
  if (coverLetter) lines.push(`Cover letter:\n${coverLetter}`);
  return lines.join("\n");
}

async function findApplication(id: string, companyId: string) {
  const application = await prisma.application.findUnique({
    where: { id },
    select: {
      id: true,
      jobId: true,
      coverLetter: true,
      job: {
        select: {
          companyId: true,
          title: true,
          description: true,
          requirements: true,
          requiredSkills: true,
          preferredSkills: true,
        },
      },
      candidate: { select: PROFILE_SELECT },
      guestApplicant: { select: { parsedData: true } },
      aiMatchScore: { select: MATCH_SELECT },
    },
  });
  if (!application || application.job.companyId !== companyId) return null;
  return application;
}

function notFound() {
  return NextResponse.json({ success: false, error: "Application not found" }, { status: 404 });
}

/** The saved match, and whether AI is set up. */
export async function GET(_req: Request, { params }: RouteParams) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const application = await findApplication(id, user.companyId);
  if (!application) return notFound();

  return NextResponse.json({
    success: true,
    data: { match: application.aiMatchScore, configured: isAiConfigured() },
  });
}

/** Runs (or re-runs) the AI match and saves it. */
export async function POST(_req: Request, { params }: RouteParams) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const application = await findApplication(id, user.companyId);
  if (!application) return notFound();

  const limited = await limitAiRequests(user.id);
  if (limited) return limited;

  const profile = buildProfile(application.candidate, application.guestApplicant?.parsedData ?? null, application.coverLetter);
  if (!profile.trim()) {
    return NextResponse.json(
      { success: false, error: "There is no CV or profile information to compare yet." },
      { status: 400 },
    );
  }

  try {
    const result = await runMatch({ job: application.job, profile });
    const data = {
      overallScore: result.overallScore,
      overallLabel: result.overallLabel,
      skillsScore: result.skillsScore,
      experienceScore: result.experienceScore,
      educationScore: result.educationScore,
      narrative: result.summary,
      scoringBreakdown: { strengths: result.strengths, gaps: result.gaps },
    };
    const match = await prisma.aIMatchScore.upsert({
      where: { applicationId: application.id },
      create: { ...data, applicationId: application.id },
      update: data,
      select: MATCH_SELECT,
    });
    // The pipeline board shows the score, so refresh the job's cached data
    await invalidateJobCaches(user.companyId, application.jobId);
    return NextResponse.json({ success: true, data: { match, configured: true } });
  } catch (error) {
    if (error instanceof AiNotConfiguredError) {
      return NextResponse.json({ success: false, error: error.message }, { status: 503 });
    }
    console.error("AI match failed:", error);
    return NextResponse.json(
      { success: false, error: "The AI check didn't work this time. Try again in a minute." },
      { status: 502 },
    );
  }
}
