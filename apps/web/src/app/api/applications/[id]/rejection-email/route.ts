import { NextResponse, after } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { previewRejectionEmail, sendRejectionEmail } from "@/lib/email-service";
import { notifyApplicationStatusChange } from "@/lib/notifications";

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
  });
  return NextResponse.json({
    success: true,
    data: { to: person?.email ?? null, from: user.email, subject: preview.subject, html: preview.html },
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
