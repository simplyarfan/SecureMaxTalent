import { NextResponse, after } from "next/server";

import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { resolveInterviewer } from "@/lib/interviewer";
import { createCandidateNotification } from "@/lib/notifications";
import {
  INVITE_SENT_ACTION,
  PROPOSABLE_STATUSES,
  PROPOSAL_STATUS,
  overlaps,
  validateProposalInput,
} from "@/lib/interview-proposals";

/** Stages that move on to Interview once an interview is set up */
const EARLY_STAGES = ["NEW", "SCREENING"];

const DAY_MS = 24 * 60 * 60 * 1000;

const SCHEDULER_ROLES = ["ADMIN", "RECRUITER", "HIRING_MANAGER"];

async function companyApplication(applicationId: string, companyId: string) {
  const application = await prisma.application.findUnique({
    where: { id: applicationId },
    select: {
      id: true,
      status: true,
      candidateId: true,
      job: { select: { companyId: true, title: true } },
    },
  });
  return application && application.job.companyId === companyId ? application : null;
}

// GET /api/applications/[id]/interview-proposals - offered times for this application, newest first
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const application = await companyApplication(id, user.companyId);
  if (!application) return NextResponse.json({ success: false, error: "Application not found" }, { status: 404 });

  const proposals = await prisma.interviewProposal.findMany({
    where: { applicationId: id },
    orderBy: { createdAt: "desc" },
    take: 10,
    select: {
      id: true,
      type: true,
      durationMinutes: true,
      slots: true,
      location: true,
      meetingUrl: true,
      message: true,
      status: true,
      interviewId: true,
      createdAt: true,
      createdBy: { select: { id: true, fullName: true } },
    },
  });

  // For booked times, say whether the interview is still on and whether the invite went out
  const interviewIds = proposals.map((p) => p.interviewId).filter((v): v is string => Boolean(v));
  const [interviews, sent] = interviewIds.length
    ? await Promise.all([
        prisma.interview.findMany({
          where: { id: { in: interviewIds } },
          select: { id: true, scheduledAt: true, status: true },
        }),
        prisma.activity.findMany({
          where: { entityType: "interview", entityId: { in: interviewIds }, action: INVITE_SENT_ACTION },
          select: { entityId: true },
        }),
      ])
    : [[], []];
  const sentIds = new Set(sent.map((a) => a.entityId));
  const byId = new Map(interviews.map((i) => [i.id, i]));

  const data = proposals.map((p) => {
    const interview = p.interviewId ? byId.get(p.interviewId) : undefined;
    return {
      ...p,
      booking: interview
        ? { scheduledAt: interview.scheduledAt, status: interview.status, inviteSent: sentIds.has(interview.id) }
        : null,
    };
  });

  return NextResponse.json({ success: true, data });
}

// POST /api/applications/[id]/interview-proposals - offer times for the candidate to pick from
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  if (!SCHEDULER_ROLES.includes(user.role)) {
    return NextResponse.json({ success: false, error: "You can't schedule interviews" }, { status: 403 });
  }

  const { id } = await params;
  const application = await companyApplication(id, user.companyId);
  if (!application) return NextResponse.json({ success: false, error: "Application not found" }, { status: 404 });
  if (!application.candidateId) {
    return NextResponse.json(
      { success: false, error: "Guest applicants can't book online. Schedule a time for them instead." },
      { status: 400 }
    );
  }
  if (!PROPOSABLE_STATUSES.includes(application.status)) {
    return NextResponse.json({ success: false, error: "This application is closed" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid request body" }, { status: 400 });
  }
  const parsed = validateProposalInput(body);
  if (!parsed.ok) return NextResponse.json({ success: false, error: parsed.error }, { status: 400 });
  const input = parsed.value;
  const interviewer = await resolveInterviewer((body as Record<string, unknown>).interviewerId, user);
  if (!interviewer) {
    return NextResponse.json({ success: false, error: "Pick someone on your team to run the interview" }, { status: 400 });
  }

  // Don't offer times that clash with the interviewer's own booked interviews
  const first = new Date(input.slots[0]);
  const last = new Date(input.slots[input.slots.length - 1]);
  const existing = await prisma.interview.findMany({
    where: {
      interviewerId: interviewer.id,
      status: "SCHEDULED",
      scheduledAt: { gte: new Date(first.getTime() - DAY_MS), lte: new Date(last.getTime() + DAY_MS) },
    },
    select: { scheduledAt: true, durationMinutes: true },
  });
  const clash = input.slots.find((slot) =>
    existing.some((iv) => overlaps(new Date(slot), input.durationMinutes, iv.scheduledAt, iv.durationMinutes))
  );
  if (clash) {
    const when = new Date(clash).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Riyadh" });
    return NextResponse.json({ success: false, error: `${interviewer.id === user.id ? "You already have" : `${interviewer.fullName} already has`} an interview at ${when}. Pick another time.` }, { status: 409 });
  }

  const proposal = await prisma.$transaction(async (tx) => {
    // One open set of times per application: a new offer replaces the old one
    await tx.interviewProposal.updateMany({
      where: { applicationId: id, status: PROPOSAL_STATUS.PENDING },
      data: { status: PROPOSAL_STATUS.CANCELLED },
    });
    const created = await tx.interviewProposal.create({
      data: {
        applicationId: id,
        interviewerId: interviewer.id,
        createdById: user.id,
        type: input.type,
        durationMinutes: input.durationMinutes,
        slots: input.slots,
        location: input.location,
        meetingUrl: input.meetingUrl,
        message: input.message,
      },
    });
    // Offering times is the step into Interview
    if (EARLY_STAGES.includes(application.status)) {
      await tx.application.update({ where: { id }, data: { status: "INTERVIEW" } });
    }
    await tx.activity.create({
      data: {
        entityType: "interview_proposal",
        entityId: created.id,
        action: "interview_times_offered",
        applicationId: id,
        userId: user.id,
        metadata: { slots: input.slots.length, type: input.type },
      },
    });
    return created;
  });

  const candidateId = application.candidateId;
  after(async () => {
    try {
      await createCandidateNotification({
        candidateId,
        type: "INTERVIEW_INVITATION",
        title: "Pick a time for your interview",
        message: `Choose the time that suits you for your ${application.job.title} interview.`,
        actionUrl: `/portal?book=${proposal.id}`,
        metadata: { proposalId: proposal.id, applicationId: id },
      });
    } catch (err) {
      console.error("Proposal notification failed:", err);
    }
  });

  return NextResponse.json({ success: true, data: proposal });
}
