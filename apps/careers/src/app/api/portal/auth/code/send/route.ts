import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { validateEmail } from "@/lib/portal-auth";
import { sendLoginCodeEmail } from "@/lib/smtp-email";
import {
  generateLoginCode,
  hashLoginCode,
  normalizeEmail,
  LOGIN_CODE_RESEND_COOLDOWN_MS,
  LOGIN_CODE_TTL_MS,
} from "@/lib/login-code";
import {
  checkSharedRateLimit,
  createRateLimitKey,
  createRateLimitHeaders,
  RATE_LIMIT_PRESETS,
} from "@/lib/rate-limit";

const MS_PER_MINUTE = 60 * 1000;

interface SendCodeBody {
  email?: unknown;
}

// POST /api/portal/auth/code/send - Email a 6 digit sign-in code (new and returning candidates)
export async function POST(request: Request) {
  try {
    const rateLimitResult = await checkSharedRateLimit(createRateLimitKey(request, "portal-code-send"), RATE_LIMIT_PRESETS.auth);
    if (!rateLimitResult.success) {
      return NextResponse.json(
        { success: false, error: "Too many codes requested. Try again in a few minutes." },
        { status: 429, headers: createRateLimitHeaders(rateLimitResult) }
      );
    }

    const body = (await request.json()) as SendCodeBody;
    const email = typeof body.email === "string" ? normalizeEmail(body.email) : "";
    if (!email || !validateEmail(email)) {
      return NextResponse.json({ success: false, error: "Enter a valid email address." }, { status: 400 });
    }

    // One email per address every 30 seconds, whoever asks for it
    const latest = await prisma.candidateLoginCode.findFirst({
      where: { email },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    });
    if (latest && Date.now() - latest.createdAt.getTime() < LOGIN_CODE_RESEND_COOLDOWN_MS) {
      const retryAfter = Math.ceil((LOGIN_CODE_RESEND_COOLDOWN_MS - (Date.now() - latest.createdAt.getTime())) / 1000);
      return NextResponse.json(
        { success: false, error: `We just sent a code. You can ask for another in ${retryAfter} seconds.`, retryAfter },
        { status: 429, headers: { "Retry-After": String(retryAfter) } }
      );
    }

    const code = generateLoginCode();

    // Only the newest code works: older ones for this email are removed
    const created = await prisma.$transaction(async (tx) => {
      await tx.candidateLoginCode.deleteMany({ where: { email } });
      return tx.candidateLoginCode.create({
        data: {
          email,
          codeHash: hashLoginCode(email, code),
          expiresAt: new Date(Date.now() + LOGIN_CODE_TTL_MS),
        },
        select: { id: true },
      });
    });

    try {
      await sendLoginCodeEmail(email, code, LOGIN_CODE_TTL_MS / MS_PER_MINUTE);
    } catch (emailError) {
      await prisma.candidateLoginCode.delete({ where: { id: created.id } });
      console.error("Failed to send sign-in code:", emailError);
      return NextResponse.json(
        { success: false, error: "We couldn't send the email. Please try again." },
        { status: 502 }
      );
    }

    // Same answer whether or not an account exists, so this can't be used to look people up
    return NextResponse.json({ success: true, data: { email } });
  } catch (error) {
    console.error("Error sending sign-in code:", error);
    return NextResponse.json({ success: false, error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
