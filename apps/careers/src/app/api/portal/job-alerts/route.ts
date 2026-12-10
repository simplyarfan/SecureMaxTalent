import { NextResponse } from "next/server";

import prisma from "@/lib/db";
import { getSession } from "@/lib/portal-auth";
import { MAX_ALERTS, validateAlertInput } from "@/lib/job-alerts";

const SELECT = { id: true, department: true, location: true, employmentType: true, keywords: true, createdAt: true } as const;

// GET /api/portal/job-alerts - the signed-in candidate's saved alerts
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ success: false, error: "Not authenticated" }, { status: 401 });
  const alerts = await prisma.jobAlert.findMany({
    where: { candidateAccountId: session.accountId },
    orderBy: { createdAt: "desc" },
    select: SELECT,
  });
  return NextResponse.json({ success: true, data: alerts });
}

// POST /api/portal/job-alerts - save the current search as an alert
export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ success: false, error: "Not authenticated" }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid request body" }, { status: 400 });
  }
  const parsed = validateAlertInput(body);
  if (!parsed.ok) return NextResponse.json({ success: false, error: parsed.error }, { status: 400 });

  const existing = await prisma.jobAlert.findMany({
    where: { candidateAccountId: session.accountId },
    select: { department: true, location: true, employmentType: true, keywords: true },
  });
  const v = parsed.value;
  if (existing.some((a) => a.department === v.department && a.location === v.location && a.employmentType === v.employmentType && a.keywords === v.keywords)) {
    return NextResponse.json({ success: false, error: "You already have this alert" }, { status: 409 });
  }
  if (existing.length >= MAX_ALERTS) {
    return NextResponse.json({ success: false, error: `You can keep up to ${MAX_ALERTS} alerts. Remove one first.` }, { status: 400 });
  }

  const alert = await prisma.jobAlert.create({ data: { candidateAccountId: session.accountId, ...v }, select: SELECT });
  return NextResponse.json({ success: true, data: alert });
}
