import { NextResponse, after } from "next/server";
import { ApplicationSource, NotificationType } from "@prisma/client";
import prisma from "@/lib/db";
import { getSession } from "@/lib/portal-auth";
import {
  createCandidateNotification,
  notifyNewApplication,
  getUsersToNotifyForJob,
} from "@/lib/notifications";
import { sendApplicationReceivedEmail } from "@/lib/smtp-email";
import {
  CV_STORAGE_ERROR,
  copySavedCvToApplication,
  copySavedDocumentToApplication,
  cvViewPath,
  readCvUpload,
  storeApplicationCv,
  type StoredCv,
} from "@/lib/application-cv";
import { cacheDelete } from "@/lib/redis";
import { readApplicantDetails } from "@/lib/applicant-details";
import { MAX_PROFILE_FILES, readAccountDocuments } from "@/lib/account-documents";

const MAX_COVER_LETTER_LENGTH = 5000;

/**
 * POST /api/careers/apply - Apply for a job from a signed-in candidate account.
 *
 * The candidate either uploads a CV for this application or uses the CV saved
 * on their profile. Either way the file is stored as-is (nothing is read or
 * extracted from it) and the application gets its own copy, so it always
 * shows the CV it was sent with.
 *
 * Body (FormData): jobId, phone, location, linkedinUrl?, cv? (File), coverLetter?, source?,
 * documentIds? (repeated: ids of extra documents saved on their profile to send along)
 *
 * Phone and location are required, as in Talent. They are saved back to the
 * candidate's profile so the next application is already filled in.
 */
export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ success: false, error: "Please sign in to apply for jobs" }, { status: 401 });
    }

    const account = await prisma.candidateAccount.findUnique({
      where: { id: session.accountId },
      select: { id: true, email: true, fullName: true, resumeFileName: true, resumeStoragePath: true },
    });
    if (!account) {
      return NextResponse.json({ success: false, error: "Account not found" }, { status: 401 });
    }

    const formData = await request.formData();
    const jobId = (formData.get("jobId") as string | null)?.trim();
    const coverLetter = (formData.get("coverLetter") as string | null)?.trim() || null;
    const source = (formData.get("source") as string | null)?.trim() || null;
    const cv = formData.get("cv");
    const documentIds = [...new Set(formData.getAll("documentIds").filter((v): v is string => typeof v === "string" && v.length > 0))];

    if (!jobId) return badRequest("Job ID is required");
    const details = readApplicantDetails(formData);
    if ("errors" in details) return badRequest(Object.values(details.errors)[0] ?? "Please check your details");
    const { phone, location, linkedinUrl } = details.data;
    if (coverLetter && coverLetter.length > MAX_COVER_LETTER_LENGTH) {
      return badRequest(`Your cover letter must be ${MAX_COVER_LETTER_LENGTH} characters or less`);
    }

    const upload = cv instanceof File && cv.size > 0 ? await readCvUpload(cv) : null;
    if (upload && "error" in upload) return badRequest(upload.error);
    if (!upload && !account.resumeStoragePath) {
      return badRequest("Please attach your CV");
    }

    // Only documents that are really on this candidate's profile can be sent.
    let savedDocuments: Awaited<ReturnType<typeof readAccountDocuments>>["documents"] = [];
    if (documentIds.length > 0) {
      if (documentIds.length > MAX_PROFILE_FILES) return badRequest("Too many documents selected");
      const { documents } = await readAccountDocuments(account.id);
      savedDocuments = documents.filter((d) => documentIds.includes(d.id));
      if (savedDocuments.length !== documentIds.length) {
        return badRequest("One of the selected documents is no longer on your profile. Please refresh and try again.");
      }
    }

    const job = await prisma.job.findUnique({
      where: { id: jobId },
      select: { id: true, title: true, companyId: true, status: true, company: { select: { name: true } } },
    });
    if (!job) return NextResponse.json({ success: false, error: "Job not found" }, { status: 404 });
    if (job.status !== "ACTIVE") return badRequest("This job is no longer accepting applications");

    const existingCandidate = await prisma.candidate.findFirst({
      where: {
        companyId: job.companyId,
        OR: [{ accountId: account.id }, { email: account.email.toLowerCase(), accountId: null }],
      },
      select: { id: true, applications: { where: { jobId }, select: { id: true } } },
    });
    if (existingCandidate && existingCandidate.applications.length > 0) {
      return NextResponse.json(
        { success: false, error: "You have already applied for this position" },
        { status: 409 }
      );
    }

    // Store this application's CV and documents before creating anything.
    // The copies go to OneDrive at the same time rather than one after another.
    let storedCv: StoredCv;
    let extraDocumentIds: string[];
    try {
      const cvCopy = upload
        ? storeApplicationCv({ ...upload, jobId, candidateId: existingCandidate?.id })
        : copySavedCvToApplication({
            storagePath: account.resumeStoragePath as string,
            fileName: account.resumeFileName || "CV.pdf",
            jobId,
            candidateId: existingCandidate?.id,
          });
      const documentCopies = savedDocuments.map((doc) =>
        copySavedDocumentToApplication({
          storagePath: doc.storagePath,
          fileName: doc.name,
          mimeType: doc.mimeType,
          jobId,
          candidateId: existingCandidate?.id,
        })
      );
      const [cvResult, documentResults] = await Promise.all([cvCopy, Promise.all(documentCopies)]);
      storedCv = cvResult;
      extraDocumentIds = documentResults.map((d) => d.documentId);
    } catch (error) {
      console.error("[Portal Apply] CV storage failed:", error instanceof Error ? error.message : error);
      return NextResponse.json({ success: false, error: CV_STORAGE_ERROR }, { status: 503 });
    }

    const resumeUrl = cvViewPath(storedCv.documentId);
    const candidateDetails = {
      fullName: account.fullName,
      email: account.email.toLowerCase(),
      phone,
      location,
      ...(linkedinUrl ? { linkedinUrl } : {}),
      resumeUrl,
      resumeFileName: storedCv.fileName,
    };

    const { application, candidate } = await prisma.$transaction(async (tx) => {
      // Keep the profile in step with what they just applied with.
      await tx.candidateAccount.update({
        where: { id: account.id },
        data: { phone, location, ...(linkedinUrl ? { linkedinUrl } : {}) },
      });

      // One candidate record per company, linked to the account.
      const candidate = existingCandidate
        ? await tx.candidate.update({
            where: { id: existingCandidate.id },
            data: { ...candidateDetails, accountId: account.id },
            select: { id: true, fullName: true, email: true },
          })
        : await tx.candidate.create({
            data: {
              ...candidateDetails,
              companyId: job.companyId,
              accountId: account.id,
              source: "CAREERS_PORTAL",
            },
            select: { id: true, fullName: true, email: true },
          });

      const application = await tx.application.create({
        data: {
          candidateId: candidate.id,
          jobId,
          status: "NEW",
          resumeUrl,
          resumeFileName: storedCv.fileName,
          profileSnapshot: {
            fullName: account.fullName,
            email: account.email,
            phone,
            location,
            linkedinUrl,
            resumeFileName: storedCv.fileName,
            snapshotAt: new Date().toISOString(),
          },
          coverLetter,
          source: ApplicationSource.DIRECT,
          sourceDetail: source || "Careers portal",
          appliedViaPortal: true,
          documents: { connect: [storedCv.documentId, ...extraDocumentIds].map((id) => ({ id })) },
        },
      });

      await tx.document.updateMany({
        where: { id: { in: [storedCv.documentId, ...extraDocumentIds] } },
        data: { candidateId: candidate.id },
      });

      await tx.activity.create({
        data: {
          application: { connect: { id: application.id } },
          action: "APPLICATION_SUBMITTED",
          entityType: "APPLICATION",
          entityId: application.id,
          metadata: {
            source: ApplicationSource.DIRECT,
            applicantName: candidate.fullName,
            applicantEmail: candidate.email,
            jobTitle: job.title,
            appliedViaPortal: true,
            documentsSent: 1 + extraDocumentIds.length,
          },
        },
      });

      return { application, candidate };
    });

    after(() =>
      createCandidateNotification({
        candidateAccountId: account.id,
        type: NotificationType.APPLICATION_SUBMITTED,
        title: "Application submitted",
        message: `Your application for ${job.title} at ${job.company.name} has been received. We'll let you know of any updates.`,
        actionUrl: "/portal",
      }).catch((err) => console.error("[Portal Apply] Candidate notification failed:", err))
    );
    after(() =>
      getUsersToNotifyForJob(jobId)
        .then((userIds) =>
          notifyNewApplication({
            applicationId: application.id,
            candidateName: candidate.fullName,
            jobTitle: job.title,
            jobId,
            notifyUserIds: userIds,
          })
        )
        .catch((err) => console.error("[Portal Apply] Team notification failed:", err))
    );
    after(() =>
      sendApplicationReceivedEmail({
        email: candidate.email,
        name: candidate.fullName,
        jobTitle: job.title,
        companyName: job.company.name,
        hasPortalAccount: true,
      }).catch((err) => console.error("[Portal Apply] Auto-reply email failed:", err))
    );

    // Let the HR app's candidate lists and job pipeline show the new applicant straight away
    cacheDelete(`candidates:${job.companyId}:*`, `jobs:${job.companyId}:*`, `job:applicants:${job.id}`).catch(() => {});

    return NextResponse.json({
      success: true,
      data: {
        applicationId: application.id,
        candidateId: candidate.id,
        jobTitle: job.title,
        companyName: job.company.name,
      },
      message: "Application submitted successfully!",
    });
  } catch (error) {
    console.error("[Portal Apply] Unexpected error:", error);
    return NextResponse.json({ success: false, error: "Failed to submit application" }, { status: 500 });
  }
}

function badRequest(error: string) {
  return NextResponse.json({ success: false, error }, { status: 400 });
}
