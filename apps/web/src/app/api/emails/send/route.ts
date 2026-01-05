import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import {
  sendApplicationReceivedEmail,
  sendInterviewScheduledEmail,
  sendRejectionEmail,
  sendOfferLetterEmail,
} from "@/lib/email-service";

// POST /api/emails/send - Send email with template
export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const body = await request.json();
    const { templateType, applicationId, candidateId } = body;

    // Validate required fields - candidateId is optional for guest applicants
    if (!templateType || !applicationId) {
      return NextResponse.json(
        { success: false, error: "Template type and application ID are required" },
        { status: 400 }
      );
    }

    // Get application with both candidate and guestApplicant data
    const application = await prisma.application.findUnique({
      where: { id: applicationId },
      include: {
        job: {
          include: {
            company: true,
          },
        },
        candidate: true,
        guestApplicant: true,
      },
    });

    if (!application) {
      return NextResponse.json(
        { success: false, error: "Application not found" },
        { status: 404 }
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

    const job = application.job;
    const company = job.company;

    let result;

    switch (templateType) {
      case "application-received":
        result = await sendApplicationReceivedEmail({
          userId: user.id,
          candidateEmail: applicantEmail,
          candidateName: applicantName,
          jobTitle: job.title,
          jobLocation: job.location || undefined,
          companyName: company?.name || "SecureMax",
          companyLogo: company?.logoUrl || undefined,
          applicationId,
          candidateId,
        });
        break;

      case "interview-scheduled":
        const { interviewDate, interviewTime, interviewType, interviewers, meetingLink, meetingLocation, additionalNotes, interviewDuration } = body;

        if (!interviewDate || !interviewTime || !interviewType) {
          return NextResponse.json(
            { success: false, error: "Interview date, time, and type are required" },
            { status: 400 }
          );
        }

        result = await sendInterviewScheduledEmail({
          userId: user.id,
          candidateEmail: applicantEmail,
          candidateName: applicantName,
          jobTitle: job.title,
          interviewDate,
          interviewTime,
          interviewDuration,
          interviewType,
          interviewers,
          meetingLink,
          meetingLocation,
          additionalNotes,
          companyName: company?.name || "SecureMax",
          companyLogo: company?.logoUrl || undefined,
          applicationId,
          candidateId,
        });
        break;

      case "rejection":
        const { feedbackMessage, encourageFutureApplications, careerPageUrl } = body;

        result = await sendRejectionEmail({
          userId: user.id,
          candidateEmail: applicantEmail,
          candidateName: applicantName,
          jobTitle: job.title,
          feedbackMessage,
          encourageFutureApplications,
          careerPageUrl: careerPageUrl || `${process.env.NEXT_PUBLIC_APP_URL}/careers`,
          companyName: company?.name || "SecureMax",
          companyLogo: company?.logoUrl || undefined,
          applicationId,
          candidateId,
        });

        // Update application status to rejected
        if (result.success) {
          await prisma.application.update({
            where: { id: applicationId },
            data: { status: "REJECTED" },
          });
        }
        break;

      case "offer-letter":
        const { offerDetails, customMessage, acceptOfferUrl, declineOfferUrl, offerId } = body;

        result = await sendOfferLetterEmail({
          userId: user.id,
          candidateEmail: applicantEmail,
          candidateName: applicantName,
          jobTitle: job.title,
          offerDetails: offerDetails || {},
          customMessage,
          acceptOfferUrl,
          declineOfferUrl,
          companyName: company?.name || "SecureMax",
          companyLogo: company?.logoUrl || undefined,
          offerId,
          applicationId,
          candidateId,
        });
        break;

      default:
        return NextResponse.json(
          { success: false, error: "Invalid template type" },
          { status: 400 }
        );
    }

    if (!result.success) {
      return NextResponse.json(
        { success: false, error: result.error || "Failed to send email" },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Email sent successfully",
    });
  } catch (error) {
    console.error("Send email error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to send email" },
      { status: 500 }
    );
  }
}
