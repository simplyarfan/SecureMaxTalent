import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

const MAX_INTERVIEWS = 300;
// A calendar never asks for more than about six weeks at once
const MAX_RANGE_DAYS = 62;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface CalendarInterview {
  id: string;
  type: string;
  scheduledAt: string;
  durationMinutes: number;
  candidateName: string;
  jobId: string;
  jobTitle: string;
  interviewerName: string | null;
  profilePath: string;
}

function parseDate(value: string | null): Date | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

// GET /api/interviews?from=ISO&to=ISO - Scheduled interviews across the company in a date range
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const from = parseDate(searchParams.get("from"));
  const to = parseDate(searchParams.get("to"));
  if (!from || !to || to <= from) {
    return NextResponse.json({ success: false, error: "Give a valid from and to date" }, { status: 400 });
  }
  if (to.getTime() - from.getTime() > MAX_RANGE_DAYS * DAY_MS) {
    return NextResponse.json({ success: false, error: "Date range is too long" }, { status: 400 });
  }

  const interviews = await prisma.interview.findMany({
    where: {
      application: { job: { companyId: user.companyId } },
      scheduledAt: { gte: from, lt: to },
      status: { in: ["SCHEDULED", "COMPLETED"] },
    },
    orderBy: { scheduledAt: "asc" },
    take: MAX_INTERVIEWS,
    select: {
      id: true,
      type: true,
      scheduledAt: true,
      durationMinutes: true,
      interviewer: { select: { fullName: true } },
      application: {
        select: {
          id: true,
          job: { select: { id: true, title: true } },
          candidate: { select: { id: true, fullName: true } },
          guestApplicant: { select: { fullName: true } },
        },
      },
    },
  });

  const data: CalendarInterview[] = interviews.map((iv) => {
    const { job, candidate, guestApplicant } = iv.application;
    return {
      id: iv.id,
      type: iv.type,
      scheduledAt: iv.scheduledAt.toISOString(),
      durationMinutes: iv.durationMinutes,
      candidateName: (candidate ?? guestApplicant)?.fullName ?? "Candidate",
      jobId: job.id,
      jobTitle: job.title,
      interviewerName: iv.interviewer?.fullName ?? null,
      profilePath: candidate
        ? `/dashboard/jobs/${job.id}/applicants/${candidate.id}`
        : `/dashboard/jobs/${job.id}/applications/${iv.application.id}`,
    };
  });

  return NextResponse.json({ success: true, data });
}
