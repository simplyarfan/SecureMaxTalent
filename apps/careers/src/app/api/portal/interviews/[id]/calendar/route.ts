import { NextResponse } from "next/server";

import prisma from "@/lib/db";
import { getSession } from "@/lib/portal-auth";
import { buildInterviewCalendar, interviewCalendarFilename } from "@/lib/interview-calendar";

// GET /api/portal/interviews/[id]/calendar - download an .ics for one of the candidate's interviews
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ success: false, error: "Not authenticated" }, { status: 401 });

  const { id } = await params;
  const interview = await prisma.interview.findUnique({
    where: { id },
    select: {
      id: true,
      type: true,
      status: true,
      scheduledAt: true,
      durationMinutes: true,
      location: true,
      meetingUrl: true,
      application: {
        select: {
          candidate: { select: { accountId: true } },
          job: { select: { title: true, company: { select: { name: true } } } },
        },
      },
    },
  });

  // Same answer for "not yours" and "doesn't exist" so ids can't be probed
  if (!interview || interview.application.candidate?.accountId !== session.accountId) {
    return NextResponse.json({ success: false, error: "Interview not found" }, { status: 404 });
  }
  if (interview.status !== "SCHEDULED") {
    return NextResponse.json({ success: false, error: "This interview is no longer scheduled" }, { status: 410 });
  }

  const { job } = interview.application;
  const ics = buildInterviewCalendar({
    interviewId: interview.id,
    jobTitle: job.title,
    companyName: job.company.name,
    type: interview.type,
    start: interview.scheduledAt,
    durationMinutes: interview.durationMinutes,
    location: interview.location,
    meetingUrl: interview.meetingUrl,
  });

  return new NextResponse(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${interviewCalendarFilename(job.title)}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
