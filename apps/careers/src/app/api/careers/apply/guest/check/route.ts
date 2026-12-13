import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import {
  checkSharedRateLimit,
  createRateLimitKey,
  createRateLimitHeaders,
  RATE_LIMIT_PRESETS,
} from "@/lib/rate-limit";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * POST /api/careers/apply/guest/check - Before a guest fills in the whole form, say
 * whether this email already applied for the job or already has an account, so
 * they can sign in instead. Returns { status: "ok" | "applied" | "account" }.
 */
export async function POST(request: Request) {
  const rateLimit = await checkSharedRateLimit(createRateLimitKey(request, "guest-apply-check"), RATE_LIMIT_PRESETS.public);
  if (!rateLimit.success) {
    return NextResponse.json(
      { success: false, error: "Too many requests. Please try again later." },
      { status: 429, headers: createRateLimitHeaders(rateLimit) }
    );
  }

  const body = (await request.json().catch(() => ({}))) as { jobId?: unknown; email?: unknown };
  const jobId = typeof body.jobId === "string" ? body.jobId : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!jobId || !EMAIL_PATTERN.test(email)) {
    return NextResponse.json({ success: false, error: "Enter a valid email" }, { status: 400 });
  }

  const [account, duplicate] = await Promise.all([
    prisma.candidateAccount.findUnique({ where: { email }, select: { id: true } }),
    prisma.application.findFirst({
      where: { jobId, OR: [{ candidate: { email } }, { guestApplicant: { email } }] },
      select: { id: true },
    }),
  ]);

  const status = duplicate ? "applied" : account ? "account" : "ok";
  return NextResponse.json({ success: true, data: { status } });
}
