import { NextResponse, after } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { previewRejectionEmail, sendRejectionEmail } from "@/lib/email-service";
import { notifyApplicationStatusChange } from "@/lib/notifications";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_SUBJECT_LENGTH = 200;
const MAX_MESSAGE_LENGTH = 10000;
const MAX_COPY_RECIPIENTS = 10;

interface SendBody {
  subject?: unknown;
  message?: unknown;
  cc?: unknown;
  bcc?: unknown;
}

type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

/** Checks a Cc or Bcc list: real addresses only, and not too many. */
function parseCopyList(value: unknown, label: string): Parsed<string[]> {
  if (value === undefined || value === null) return { ok: true, value: [] };
  if (!Array.isArray(value)) return { ok: false, error: `${label} must be a list of email addresses` };
  const emails = value.map((v) => (typeof v === "string" ? v.trim() : "")).filter(Boolean);
  if (emails.length > MAX_COPY_RECIPIENTS) return { ok: false, error: `${label} can have up to ${MAX_COPY_RECIPIENTS} addresses` };
  const bad = emails.find((e) => !EMAIL_PATTERN.test(e));
  if (bad) return { ok: false, error: `${bad} isn't a valid email address` };
  return { ok: true, value: Array.from(new Set(emails.map((e) => e.toLowerCase()))) };
}

/** An edited subject and text, if the recruiter sent one. Both or neither. */
function parseLetter(body: SendBody): Parsed<{ subject: string; message: string } | undefined> {
  if (body.subject === undefined && body.message === undefined) return { ok: true, value: undefined };
  const subject = typeof body.subject === "string" ? body.subject.trim() : "";
  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!subject) return { ok: false, error: "Add a subject" };
  if (!message) return { ok: false, error: "Add a message" };
  if (subject.length > MAX_SUBJECT_LENGTH) return { ok: false, error: "The subject is too long" };
  if (message.length > MAX_MESSAGE_LENGTH) return { ok: false, error: "The message is too long" };
  return { ok: true, value: { subject, message } };
}

// GET /api/applications/[id]/rejection-email - Preview the rejection email before sending
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }
  const { id: applicationId } = await params;
  const application = await prisma.application.findUnique({
    where: { id: applicationId },
    select: {
      candidate: { select: { fullName: true, email: true } },
      guestApplicant: { select: { fullName: true, email: true } },
      job: { select: { title: true, companyId: true, company: { select: { name: true, logoUrl: true } } } },
    },
  });
  if (!application || application.job.companyId !== user.companyId) {
    return NextResponse.json({ success: false, error: "Application not found" }, { status: 404 });
  }
  const person = application.candidate ?? application.guestApplicant;
  const preview = previewRejectionEmail({
    candidateName: person?.fullName || "Candidate",
    jobTitle: application.job.title,
    companyName: application.job.company?.name || undefined,
    companyLogo: application.job.company?.logoUrl || undefined,
    senderName: user.fullName,
  });
  return NextResponse.json({
    success: true,
    data: {
      to: person?.email ?? null,
      from: user.email,
      subject: preview.subject,
      message: preview.message,
      html: preview.html,
      companyName: application.job.company?.name ?? null,
      companyLogo: application.job.company?.logoUrl ?? null,
    },
  });
}

// POST /api/applications/[id]/rejection-email - Send rejection email to applicant
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { id: applicationId } = await params;

    // Optional edits: subject, text, Cc and Bcc. An empty body sends the standard letter.
    const body: SendBody = await request.json().catch(() => ({}));
    const letter = parseLetter(body);
    if (!letter.ok) return NextResponse.json({ success: false, error: letter.error }, { status: 400 });
    const cc = parseCopyList(body.cc, "Cc");
    if (!cc.ok) return NextResponse.json({ success: false, error: cc.error }, { status: 400 });
    const bcc = parseCopyList(body.bcc, "Bcc");
    if (!bcc.ok) return NextResponse.json({ success: false, error: bcc.error }, { status: 400 });

    // Get application with both candidate and guestApplicant data
    const application = await prisma.application.findUnique({
      where: { id: applicationId },
      include: {
        candidate: true,
        guestApplicant: true,
        job: {
          include: {
            company: true,
          },
        },
      },
    });

    if (!application || application.job.companyId !== user.companyId) {
      return NextResponse.json(
        { success: false, error: "Application not found" },
        { status: 404 }
      );
    }

    // Check if rejection email was already sent
    if (application.rejectionEmailSentAt) {
      return NextResponse.json(
        { success: false, error: "Rejection email has already been sent for this application" },
        { status: 400 }
      );
    }

    // Verify application is in rejected status
    if (application.status !== "REJECTED") {
      return NextResponse.json(
        { success: false, error: "Can only send rejection email for rejected applications" },
        { status: 400 }
      );
    }

    // Handle both registered candidates and guest applicants
    const isGuestApplicant = !application.candidate && !!application.guestApplicant;
    const applicantEmail = isGuestApplicant
      ? application.guestApplicant!.email
      : application.candidate?.email;
    const applicantName = isGuestApplicant
      ? application.guestApplicant!.fullName
      : application.candidate?.fullName || "Candidate";

    if (!applicantEmail) {
      return NextResponse.json(
        { success: false, error: "No email address found for applicant" },
        { status: 400 }
      );
    }

    // Send rejection email
    const result = await sendRejectionEmail({
      userId: user.id,
      senderName: user.fullName,
      candidateEmail: applicantEmail,
      candidateName: applicantName,
      jobTitle: application.job.title,
      companyName: application.job.company?.name || "The Company",
      companyLogo: application.job.company?.logoUrl || undefined,
      encourageFutureApplications: true,
      applicationId: applicationId,
      candidateId: application.candidateId || undefined,
      // No edits: send the same standard letter the dialog shows
      letter:
        letter.value ??
        previewRejectionEmail({
          candidateName: applicantName,
          jobTitle: application.job.title,
          companyName: application.job.company?.name || undefined,
          senderName: user.fullName,
        }),
      ccEmails: cc.value.length ? cc.value : undefined,
      bccEmails: bcc.value.length ? bcc.value : undefined,
    });

    if (!result.success) {
      console.error("[Rejection Email] Failed to send:", result.error);
      return NextResponse.json(
        { success: false, error: result.error || "Failed to send rejection email" },
        { status: 500 }
      );
    }

    // Update application with rejection email sent timestamp
    await prisma.application.update({
      where: { id: applicationId },
      data: {
        rejectionEmailSentAt: new Date(),
        rejectionEmailSentById: user.id,
      },
    });

    // Show the same update in the candidate's portal (non-blocking)
    after(() =>
      notifyApplicationStatusChange(applicationId, "REJECTED").catch((err) =>
        console.error("Candidate notification failed:", err)
      )
    );

    // Create activity record
    await prisma.activity.create({
      data: {
        applicationId,
        userId: user.id,
        action: "REJECTION_EMAIL_SENT",
        entityType: "APPLICATION",
        entityId: applicationId,
        metadata: {
          recipientName: applicantName,
          recipientEmail: applicantEmail,
          isGuestApplicant,
          jobTitle: application.job.title,
          edited: !!letter.value,
          ccCount: cc.value.length,
          bccCount: bcc.value.length,
        },
      },
    });

    return NextResponse.json({
      success: true,
      message: "Rejection email sent successfully",
    });
  } catch (error) {
    console.error("Error sending rejection email:", error);
    return NextResponse.json(
      { success: false, error: "Failed to send rejection email" },
      { status: 500 }
    );
  }
}
