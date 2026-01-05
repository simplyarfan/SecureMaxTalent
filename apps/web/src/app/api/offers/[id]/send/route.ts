import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { sendOfferLetterEmail } from "@/lib/email-service";

// POST /api/offers/[id]/send - Send offer letter email
export async function POST(
  request: NextRequest,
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

    const { id } = await params;

    // Get the offer with all related data
    const offer = await prisma.offer.findUnique({
      where: { id },
      include: {
        application: {
          include: {
            candidate: true,
            guestApplicant: true,
            job: true,
          },
        },
      },
    });

    if (!offer) {
      return NextResponse.json(
        { success: false, error: "Offer not found" },
        { status: 404 }
      );
    }

    // Only allow sending draft or pending offers
    if (offer.status !== "DRAFT" && offer.status !== "PENDING") {
      return NextResponse.json(
        { success: false, error: "Can only send draft or pending offers" },
        { status: 400 }
      );
    }

    // Handle both registered candidates and guest applicants
    const isGuestApplicant = !offer.application.candidate && !!offer.application.guestApplicant;
    const applicantEmail = isGuestApplicant
      ? offer.application.guestApplicant!.email
      : offer.application.candidate?.email;
    const applicantName = isGuestApplicant
      ? offer.application.guestApplicant!.fullName
      : offer.application.candidate?.fullName || "Candidate";

    if (!applicantEmail) {
      return NextResponse.json(
        { success: false, error: "No email address found for applicant" },
        { status: 400 }
      );
    }

    // Get company info
    const company = await prisma.company.findFirst({
      where: { id: user.companyId || undefined },
    });

    // Build offer details - only include filled fields
    const offerDetails: Record<string, string | undefined> = {};

    if (offer.salary) offerDetails.salary = offer.salary.toString();
    if (offer.startDate)
      offerDetails.startDate = offer.startDate.toISOString();
    if (offer.acceptanceDeadline)
      offerDetails.responseDeadline = offer.acceptanceDeadline.toISOString();
    if (offer.benefitsSummary) offerDetails.benefits = offer.benefitsSummary;
    if (offer.probationPeriod) offerDetails.probationPeriod = offer.probationPeriod;
    if (offer.workingHours) offerDetails.workingHours = offer.workingHours;
    if (offer.workLocation) offerDetails.location = offer.workLocation;

    // Send the offer letter email
    const result = await sendOfferLetterEmail({
      userId: user.id,
      candidateEmail: applicantEmail,
      candidateName: applicantName,
      jobTitle: offer.application.job.title,
      offerDetails,
      customMessage: offer.additionalNotes || undefined,
      companyName: company?.name || "SecureMax",
      companyLogo: company?.logoUrl || undefined,
      offerId: offer.id,
      applicationId: offer.applicationId,
      candidateId: offer.application.candidateId || undefined,
    });

    if (!result.success) {
      return NextResponse.json(
        { success: false, error: result.error || "Failed to send offer letter" },
        { status: 500 }
      );
    }

    // Update offer status to pending (sent)
    await prisma.offer.update({
      where: { id },
      data: {
        status: "PENDING",
        sentAt: new Date(),
      },
    });

    return NextResponse.json({
      success: true,
      message: "Offer letter sent successfully",
    });
  } catch (error) {
    console.error("Send offer error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to send offer letter" },
      { status: 500 }
    );
  }
}
