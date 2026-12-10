import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { sendBookingInvite } from "@/lib/booking-invite";

const SCHEDULER_ROLES = ["ADMIN", "RECRUITER", "HIRING_MANAGER"];

// POST /api/interviews/[id]/send-invite - send the invite for an interview the candidate booked
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  if (!SCHEDULER_ROLES.includes(user.role)) {
    return NextResponse.json({ success: false, error: "You can't send interview invites" }, { status: 403 });
  }

  const { id } = await params;
  const result = await sendBookingInvite(id, {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    microsoftEmail: user.microsoftEmail ?? null,
    microsoftConnected: Boolean(user.microsoftConnected),
    companyId: user.companyId,
  });
  if (!result.ok) return NextResponse.json({ success: false, error: result.error }, { status: result.status });
  return NextResponse.json({ success: true, data: { meetingUrl: result.meetingUrl } });
}
