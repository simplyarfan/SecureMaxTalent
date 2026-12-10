import { NextResponse } from "next/server";

import prisma from "@/lib/db";
import { getSession } from "@/lib/portal-auth";

// DELETE /api/portal/job-alerts/[id] - stop an alert
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ success: false, error: "Not authenticated" }, { status: 401 });
  const { id } = await params;
  // Scoped delete: only removes the alert if it belongs to this candidate
  const result = await prisma.jobAlert.deleteMany({ where: { id, candidateAccountId: session.accountId } });
  if (result.count === 0) return NextResponse.json({ success: false, error: "Alert not found" }, { status: 404 });
  return NextResponse.json({ success: true });
}
