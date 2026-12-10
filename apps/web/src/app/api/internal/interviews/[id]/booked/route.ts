import { timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";

import prisma from "@/lib/db";
import { sendBookingInvite } from "@/lib/booking-invite";

// POST /api/internal/interviews/[id]/booked
// Called by the careers site right after a candidate books one of the offered times.
// Sends the invite (with a Teams meeting for video calls) from the mailbox of whoever offered
// the times. Protected by INTERNAL_API_SECRET, shared by both apps.

function authorized(request: Request): boolean {
  const secret = process.env.INTERNAL_API_SECRET;
  if (!secret) return false;
  const given = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!authorized(request)) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const proposal = await prisma.interviewProposal.findFirst({
    where: { interviewId: id },
    select: {
      createdBy: {
        select: { id: true, fullName: true, email: true, microsoftEmail: true, microsoftConnected: true, companyId: true },
      },
    },
  });
  if (!proposal) return NextResponse.json({ success: false, error: "Not a booked interview" }, { status: 404 });

  const result = await sendBookingInvite(id, proposal.createdBy);
  if (!result.ok) return NextResponse.json({ success: false, error: result.error }, { status: result.status });
  return NextResponse.json({ success: true, data: { meetingUrl: result.meetingUrl } });
}
