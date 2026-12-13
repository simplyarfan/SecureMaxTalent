import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { createSession } from "@/lib/portal-auth";
import { linkGuestApplications } from "@/lib/link-guest-applications";
import { carryOverGuestCv, carryOverGuestDetails, guestNameForEmail } from "@/lib/guest-carry-over";
import {
  checkLoginCode,
  normalizeEmail,
  LOGIN_CODE_ERRORS,
  MIN_NAME_LENGTH,
} from "@/lib/login-code";
import { checkSharedRateLimit, createRateLimitKey, createRateLimitHeaders } from "@/lib/rate-limit";

// Each code also locks after 5 wrong tries; this stops one address guessing across many emails
const VERIFY_RATE_LIMIT = { limit: 20, windowMs: 15 * 60 * 1000 };
const MAX_NAME_LENGTH = 120;

interface VerifyCodeBody {
  email?: unknown;
  code?: unknown;
  fullName?: unknown;
}

// POST /api/portal/auth/code/verify - Sign in, or sign up when the email is new
export async function POST(request: Request) {
  try {
    const rateLimitResult = await checkSharedRateLimit(createRateLimitKey(request, "portal-code-verify"), VERIFY_RATE_LIMIT);
    if (!rateLimitResult.success) {
      return NextResponse.json(
        { success: false, error: "Too many tries. Wait a few minutes and send a new code." },
        { status: 429, headers: createRateLimitHeaders(rateLimitResult) }
      );
    }

    const body = (await request.json()) as VerifyCodeBody;
    const email = typeof body.email === "string" ? normalizeEmail(body.email) : "";
    const code = typeof body.code === "string" ? body.code.trim() : "";
    const fullName = typeof body.fullName === "string" ? body.fullName.trim().slice(0, MAX_NAME_LENGTH) : "";
    if (!email || !code) {
      return NextResponse.json({ success: false, error: "Enter the code from your email." }, { status: 400 });
    }

    const record = await prisma.candidateLoginCode.findFirst({
      where: { email },
      orderBy: { createdAt: "desc" },
    });
    if (!record) {
      return NextResponse.json({ success: false, error: LOGIN_CODE_ERRORS.expired, code: "expired" }, { status: 400 });
    }

    const check = checkLoginCode(record, email, code);
    if (check !== "ok") {
      if (check === "wrong_code") {
        await prisma.candidateLoginCode.update({ where: { id: record.id }, data: { attempts: { increment: 1 } } });
      }
      return NextResponse.json({ success: false, error: LOGIN_CODE_ERRORS[check], code: check }, { status: 400 });
    }

    const existing = await prisma.candidateAccount.findUnique({ where: { email } });

    // New email: the code is good, but we need a name before making the account
    if (!existing && fullName.length < MIN_NAME_LENGTH) {
      await prisma.candidateLoginCode.update({ where: { id: record.id }, data: { verifiedAt: new Date() } });
      // If they applied as a guest before, start the name box with that name
      const suggestedName = await guestNameForEmail(email);
      return NextResponse.json({ success: true, data: { needsName: true, suggestedName } });
    }

    const now = new Date();
    const account = await prisma.$transaction(async (tx) => {
      await tx.candidateLoginCode.deleteMany({ where: { email } });
      if (existing) {
        // Getting the code proves they own the inbox
        return existing.isEmailVerified
          ? existing
          : tx.candidateAccount.update({
              where: { id: existing.id },
              data: { isEmailVerified: true, emailVerifiedAt: now, verificationToken: null },
            });
      }
      return tx.candidateAccount.create({
        data: { email, fullName, isEmailVerified: true, emailVerifiedAt: now },
      });
    });

    // Every sign-in, so applications made as a guest before or after signing up are always theirs
    await linkGuestApplications(account);
    // Details from any guest application fill the gaps in their profile
    await carryOverGuestDetails(account.id);
    // A new account starts with the CV from their guest application, if there is one
    if (!existing) await carryOverGuestCv(account.id);

    await createSession({ id: account.id, email: account.email, fullName: account.fullName });

    return NextResponse.json({
      success: true,
      data: { id: account.id, email: account.email, fullName: account.fullName, isNew: !existing },
    });
  } catch (error) {
    console.error("Error checking sign-in code:", error);
    return NextResponse.json({ success: false, error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
