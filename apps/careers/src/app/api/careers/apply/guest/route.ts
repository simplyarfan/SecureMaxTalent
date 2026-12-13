import { NextResponse, after } from "next/server";
import { ApplicationSource } from "@prisma/client";
import prisma from "@/lib/db";
import { notifyNewApplication, getUsersToNotifyForJob } from "@/lib/notifications";
import { sendApplicationReceivedEmail } from "@/lib/smtp-email";
import {
  checkSharedRateLimit,
  createRateLimitKey,
  createRateLimitHeaders,
  RATE_LIMIT_PRESETS,
} from "@/lib/rate-limit";
import { CV_STORAGE_ERROR, cvViewPath, readCvUpload, storeApplicationCv } from "@/lib/application-cv";
import { readApplicantDetails } from "@/lib/applicant-details";
import { cacheDelete } from "@/lib/redis";

const MAX_NOTE_LENGTH = 2000;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * POST /api/careers/apply/guest - Apply without an account.
 *
 * The candidate gives their name, email, phone, location, optional LinkedIn and note, and their
 * CV. The CV is stored as uploaded; nothing is read or extracted from it.
 * If the CV can't be stored, nothing is created and the candidate is asked
 * to retry, so an application never exists without its CV.
 *
 * Body (FormData): jobId, fullName, email, phone, location, linkedinUrl?, cv, additionalNote?, source?
 */
export async function POST(request: Request) {
  try {
    const rateLimit = await checkSharedRateLimit(createRateLimitKey(request, "guest-apply"), RATE_LIMIT_PRESETS.heavy);
    if (!rateLimit.success) {
      return NextResponse.json(
        { success: false, error: "Too many application attempts. Please try again later." },
        { status: 429, headers: createRateLimitHeaders(rateLimit) }
      );
    }

    const formData = await request.formData();
    const jobId = (formData.get("jobId") as string | null)?.trim();
    const fullName = (formData.get("fullName") as string | null)?.trim() || "";
    const email = (formData.get("email") as string | null)?.trim().toLowerCase() || "";
    const additionalNote = (formData.get("additionalNote") as string | null)?.trim() || null;
    const source = (formData.get("source") as string | null)?.trim() || null;
    const cv = formData.get("cv");

    if (!jobId) return badRequest("Job ID is required");
    if (fullName.length < 2) return badRequest("Please enter your full name");
    if (!EMAIL_PATTERN.test(email)) return badRequest("Please enter a valid email address");
    const details = readApplicantDetails(formData);
    if ("errors" in details) return badRequest(Object.values(details.errors)[0] ?? "Please check your details");
    const { phone, location, linkedinUrl } = details.data;
    if (additionalNote && additionalNote.length > MAX_NOTE_LENGTH) {
      return badRequest(`Your note must be ${MAX_NOTE_LENGTH} characters or less`);
    }
    if (!(cv instanceof File)) return badRequest("Please attach your CV");

    const upload = await readCvUpload(cv);
    if ("error" in upload) return badRequest(upload.error);

    // Registered candidates should apply from their account so it shows up there.
    const existingAccount = await prisma.candidateAccount.findUnique({ where: { email } });
    if (existingAccount) {
      return NextResponse.json(
        {
          success: false,
          error: "An account with this email already exists. Please sign in to apply.",
          code: "ACCOUNT_EXISTS",
        },
        { status: 409 }
      );
    }

    const job = await prisma.job.findUnique({
      where: { id: jobId },
      select: { id: true, title: true, companyId: true, status: true, company: { select: { name: true } } },
    });
    if (!job) return NextResponse.json({ success: false, error: "Job not found" }, { status: 404 });
    if (job.status !== "ACTIVE") return badRequest("This job is no longer accepting applications");

    const duplicate = await prisma.application.findFirst({
      where: {
        jobId,
        OR: [{ candidate: { email } }, { guestApplicant: { email } }],
      },
      select: { id: true },
    });
    if (duplicate) {
      return NextResponse.json(
        { success: false, error: "You have already applied for this position", code: "ALREADY_APPLIED" },
        { status: 409 }
      );
    }

    // Store the CV first. If this fails, stop before creating anything.
    let storedCv;
    try {
      storedCv = await storeApplicationCv({ ...upload, jobId });
    } catch (error) {
      console.error("[Guest Apply] CV storage failed:", error instanceof Error ? error.message : error);
      return NextResponse.json({ success: false, error: CV_STORAGE_ERROR }, { status: 503 });
    }

    const resumeUrl = cvViewPath(storedCv.documentId);

    const { application, candidateName } = await prisma.$transaction(async (tx) => {
      // Reuse the company's existing record for this email, or create one.
      const existing = await tx.candidate.findFirst({
        where: { email, companyId: job.companyId },
        select: { id: true, fullName: true, phone: true, location: true, linkedinUrl: true },
      });

      const candidate =
        existing ??
        (await tx.candidate.create({
          data: {
            fullName,
            email,
            phone,
            location,
            linkedinUrl,
            companyId: job.companyId,
            source: "GUEST",
            resumeUrl,
            resumeFileName: storedCv.fileName,
          },
          select: { id: true, fullName: true, phone: true, location: true, linkedinUrl: true },
        }));

      if (existing) {
        // Keep the newest CV and the contact details they just gave us.
        await tx.candidate.update({
          where: { id: existing.id },
          data: {
            resumeUrl,
            resumeFileName: storedCv.fileName,
            phone,
            location,
            ...(linkedinUrl ? { linkedinUrl } : {}),
          },
        });
      }

      const created = await tx.application.create({
        data: {
          candidateId: candidate.id,
          jobId,
          status: "NEW",
          resumeUrl,
          resumeFileName: storedCv.fileName,
          profileSnapshot: {
            fullName,
            email,
            phone,
            location,
            linkedinUrl: linkedinUrl ?? candidate.linkedinUrl,
            resumeFileName: storedCv.fileName,
            snapshotAt: new Date().toISOString(),
          },
          coverLetter: additionalNote,
          source: ApplicationSource.GUEST,
          sourceDetail: source || "Careers site",
          appliedViaPortal: false,
          documents: { connect: { id: storedCv.documentId } },
        },
      });

      await tx.document.update({
        where: { id: storedCv.documentId },
        data: { candidateId: candidate.id },
      });

      await tx.activity.create({
        data: {
          application: { connect: { id: created.id } },
          action: "APPLICATION_SUBMITTED",
          entityType: "APPLICATION",
          entityId: created.id,
          metadata: {
            source: ApplicationSource.GUEST,
            applicantName: candidate.fullName,
            applicantEmail: email,
            jobTitle: job.title,
          },
        },
      });

      return { application: created, candidateName: candidate.fullName };
    });

    // Notify the hiring team and send the auto-reply after the response is sent.
    after(() =>
      getUsersToNotifyForJob(jobId)
        .then((userIds) =>
          notifyNewApplication({
            applicationId: application.id,
            candidateName,
            jobTitle: job.title,
            jobId,
            notifyUserIds: userIds,
          })
        )
        .catch((err) => console.error("[Guest Apply] Team notification failed:", err))
    );
    after(() =>
      sendApplicationReceivedEmail({
        email,
        name: candidateName,
        jobTitle: job.title,
        companyName: job.company.name,
        hasPortalAccount: false,
      }).catch((err) => console.error("[Guest Apply] Auto-reply email failed:", err))
    );

    // Let the HR app's candidate lists and job pipeline show the new applicant straight away
    cacheDelete(`candidates:${job.companyId}:*`, `jobs:${job.companyId}:*`, `job:applicants:${job.id}`).catch(() => {});

    return NextResponse.json({
      success: true,
      data: {
        applicationId: application.id,
        jobTitle: job.title,
        companyName: job.company.name,
      },
      message: "Your application has been submitted. We'll review it and get back to you.",
    });
  } catch (error) {
    console.error("[Guest Apply] Unexpected error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to submit application. Please try again." },
      { status: 500 }
    );
  }
}

function badRequest(error: string) {
  return NextResponse.json({ success: false, error }, { status: 400 });
}
