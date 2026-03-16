import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import {
  hashPassword,
  validatePassword,
  validateEmail,
  generateToken,
  createSession,
} from "@/lib/portal-auth";
import { sendVerificationEmail } from "@/lib/smtp-email";
import {
  checkRateLimit,
  createRateLimitKey,
  createRateLimitHeaders,
  RATE_LIMIT_PRESETS,
} from "@/lib/rate-limit";

// POST /api/portal/auth/register - Register new candidate account
export async function POST(request: Request) {
  try {
    // Rate limit registration attempts
    const rateLimitKey = createRateLimitKey(request, "portal-register");
    const rateLimitResult = checkRateLimit(rateLimitKey, RATE_LIMIT_PRESETS.auth);

    if (!rateLimitResult.success) {
      return NextResponse.json(
        { success: false, error: "Too many registration attempts. Please try again later." },
        { status: 429, headers: createRateLimitHeaders(rateLimitResult) }
      );
    }

    const body = await request.json();
    const { email, password, fullName, phone } = body;

    // Validate required fields
    if (!email || !password || !fullName) {
      return NextResponse.json(
        { success: false, error: "Email, password, and full name are required" },
        { status: 400 }
      );
    }

    // Validate email format
    if (!validateEmail(email)) {
      return NextResponse.json(
        { success: false, error: "Invalid email format" },
        { status: 400 }
      );
    }

    // Validate password strength
    const passwordValidation = validatePassword(password);
    if (!passwordValidation.valid) {
      return NextResponse.json(
        { success: false, error: passwordValidation.error },
        { status: 400 }
      );
    }

    // Check if account already exists
    const existingAccount = await prisma.candidateAccount.findUnique({
      where: { email: email.toLowerCase() },
    });

    if (existingAccount) {
      return NextResponse.json(
        { success: false, error: "An account with this email already exists" },
        { status: 409 }
      );
    }

    // Hash password
    const passwordHash = await hashPassword(password);

    // Generate verification token
    const verificationToken = generateToken();

    // Create account
    const account = await prisma.candidateAccount.create({
      data: {
        email: email.toLowerCase(),
        passwordHash,
        fullName,
        phone: phone || null,
        verificationToken,
        isEmailVerified: false,
      },
    });

    // Link any existing guest applications to this new account
    // This connects anonymous applications made with the same email
    try {
      // Find all guest applicants with this email
      const guestApplicants = await prisma.guestApplicant.findMany({
        where: { email: email.toLowerCase() },
        include: {
          application: {
            select: { id: true, jobId: true },
          },
        },
      });

      if (guestApplicants.length > 0) {
        // Get unique company IDs from guest applications
        const companyIds = [...new Set(guestApplicants.map((g) => g.companyId))];

        for (const companyId of companyIds) {
          // Find or create a Candidate profile for this company
          let candidate = await prisma.candidate.findFirst({
            where: {
              email: email.toLowerCase(),
              companyId,
            },
          });

          if (!candidate) {
            // Get the first guest applicant for this company to use their data
            const guestForCompany = guestApplicants.find((g) => g.companyId === companyId);

            candidate = await prisma.candidate.create({
              data: {
                email: email.toLowerCase(),
                fullName: account.fullName,
                phone: guestForCompany?.phone || account.phone || null,
                location: guestForCompany?.location || null,
                linkedinUrl: guestForCompany?.linkedinUrl || null,
                portfolioUrl: guestForCompany?.portfolioUrl || null,
                skills: (guestForCompany?.parsedData as { skills?: string[] } | null)?.skills || [],
                companyId,
                accountId: account.id,
                source: "Direct",
              },
            });
          } else {
            // Link existing candidate to this account and update name to registration name
            await prisma.candidate.update({
              where: { id: candidate.id },
              data: {
                accountId: account.id,
                fullName: account.fullName, // Trust user's self-provided name
                phone: account.phone || candidate.phone, // Update phone if provided
              },
            });
          }

          // Link all applications from guest applicants to this candidate
          const guestIdsForCompany = guestApplicants
            .filter((g) => g.companyId === companyId)
            .map((g) => g.id);

          await prisma.application.updateMany({
            where: {
              guestApplicantId: { in: guestIdsForCompany },
            },
            data: {
              candidateId: candidate.id,
              guestApplicantId: null,
            },
          });

          // Update profileSnapshot.fullName for ALL applications of this candidate
          // This is the ONLY field that can ever be changed in snapshots
          const allApplications = await prisma.application.findMany({
            where: { candidateId: candidate.id },
            select: { id: true, profileSnapshot: true },
          });

          for (const app of allApplications) {
            if (app.profileSnapshot && typeof app.profileSnapshot === "object") {
              const snapshot = app.profileSnapshot as Record<string, unknown>;
              await prisma.application.update({
                where: { id: app.id },
                data: {
                  profileSnapshot: {
                    ...snapshot,
                    fullName: account.fullName, // Update to registration name
                  },
                },
              });
            }
          }
        }

        console.log(`[Registration] Linked ${guestApplicants.length} guest application(s) to new account: ${account.email}`);
      }
    } catch (linkError) {
      // Don't fail registration if linking fails - just log it
      console.error("[Registration] Failed to link guest applications:", linkError);
    }

    // Send verification email - MUST succeed or registration fails
    try {
      await sendVerificationEmail(account.email, account.fullName, verificationToken);
    } catch (emailError) {
      // Rollback: delete the account if email fails
      await prisma.candidateAccount.delete({ where: { id: account.id } });
      console.error("Failed to send verification email:", emailError);
      return NextResponse.json(
        { success: false, error: "Failed to send verification email. Please try again." },
        { status: 500 }
      );
    }

    // Create session and set cookie only after email is sent
    await createSession({
      id: account.id,
      email: account.email,
      fullName: account.fullName,
    });

    return NextResponse.json({
      success: true,
      data: {
        id: account.id,
        email: account.email,
        fullName: account.fullName,
        isEmailVerified: account.isEmailVerified,
      },
      message: "Account created successfully. Please check your email to verify your account.",
    });
  } catch (error) {
    console.error("Error registering candidate:", error);
    return NextResponse.json(
      { success: false, error: "Failed to create account" },
      { status: 500 }
    );
  }
}
