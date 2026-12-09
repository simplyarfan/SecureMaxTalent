import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { sendEmail as sendMicrosoftEmail, EmailOptions } from "@/lib/microsoft-graph";
import { EmailTemplateType } from "@prisma/client";

// Map frontend template types to Prisma enum values
function mapTemplateTypeToPrisma(templateType: string): EmailTemplateType {
  const mapping: Record<string, EmailTemplateType> = {
    "INITIAL_ACKNOWLEDGEMENT": "APPLICATION_RECEIVED",
    "INTERVIEW_OPPORTUNITY": "INTERVIEW_SCHEDULED",
    "APPLICATION_UPDATE": "REJECTION",
    "GENERAL": "GENERAL",
  };
  return mapping[templateType] || "GENERAL";
}

// GET /api/applications/[id]/communication - Get email communications for an application
export async function GET(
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

    const { id } = await params;

    // Verify application exists
    const application = await prisma.application.findFirst({
      where: { id, job: { companyId: user.companyId } },
      select: { id: true },
    });

    if (!application) {
      return NextResponse.json(
        { success: false, error: "Application not found" },
        { status: 404 }
      );
    }

    // Get email logs for this application
    const emailLogs = await prisma.emailLog.findMany({
      where: { applicationId: id },
      orderBy: { sentAt: "desc" },
      include: {
        sentBy: { select: { id: true, fullName: true, avatarUrl: true } },
      },
    });

    // Shape each log the way the communication tab reads it
    const communications = emailLogs.map((log) => ({
      ...log,
      type: "sent" as const,
      isFromCandidate: false,
      sentFromApp: true,
      from: log.senderEmail,
      fromName: log.sentBy?.fullName ?? log.senderEmail,
      to: log.recipientEmail,
    }));

    // Check if Microsoft Graph is connected for the current user
    const microsoftConnected = user.microsoftConnected ?? false;

    return NextResponse.json({
      success: true,
      data: {
        communications,
        microsoftConnected,
      },
    });
  } catch (error) {
    console.error("Error fetching communications:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch communications" },
      { status: 500 }
    );
  }
}

// POST /api/applications/[id]/communication - Send email to applicant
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
    const body = await request.json();
    const {
      subject,
      content,
      templateType = "GENERAL",
      ccEmails = [],
      bccEmails = [],
      isRejection = false,
    } = body;

    if (!subject || !content) {
      return NextResponse.json(
        { success: false, error: "Subject and content are required" },
        { status: 400 }
      );
    }

    // Get application with both candidate and guestApplicant data
    const application = await prisma.application.findFirst({
      where: { id: applicationId, job: { companyId: user.companyId } },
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

    // Check if Microsoft is connected
    if (!user.microsoftConnected) {
      return NextResponse.json(
        { success: false, error: "Microsoft account not connected. Please connect your Microsoft account in Settings to send emails." },
        { status: 400 }
      );
    }

    // Send email using Microsoft Graph
    const emailOptions: EmailOptions = {
      to: applicantEmail,
      subject: subject.trim(),
      htmlBody: content,
      cc: ccEmails.length > 0 ? ccEmails : undefined,
      bcc: bccEmails.length > 0 ? bccEmails : undefined,
    };

    const result = await sendMicrosoftEmail(user.id, emailOptions);

    if (!result.success) {
      console.error("[Communication] Email send failed:", result.error);
      return NextResponse.json(
        { success: false, error: result.error || "Failed to send email" },
        { status: 500 }
      );
    }

    // Create email log
    const emailLog = await prisma.emailLog.create({
      data: {
        sentById: user.id,
        senderEmail: user.email,
        candidateId: application.candidateId || null,
        applicationId,
        templateType: mapTemplateTypeToPrisma(templateType),
        subject: subject.trim(),
        body: content,
        recipientEmail: applicantEmail,
        ccEmails: ccEmails || [],
        bccEmails: bccEmails || [],
        microsoftMessageId: result.messageId || null,
      },
    });

    // Create activity record
    await prisma.activity.create({
      data: {
        applicationId,
        userId: user.id,
        action: "EMAIL_SENT",
        entityType: "APPLICATION",
        entityId: applicationId,
        metadata: {
          templateType,
          emailLogId: emailLog.id,
          subject: subject.trim(),
          recipientName: applicantName,
          recipientEmail: applicantEmail,
          isGuestApplicant,
        },
      },
    });

    // If this was a rejection email, update application status
    if (isRejection && templateType === "APPLICATION_UPDATE") {
      await prisma.application.update({
        where: { id: applicationId },
        data: { status: "REJECTED" },
      });
    }

    return NextResponse.json({
      success: true,
      message: "Email sent successfully",
      emailLogId: emailLog.id,
    });
  } catch (error) {
    console.error("Error sending communication:", error);
    return NextResponse.json(
      { success: false, error: "Failed to send communication" },
      { status: 500 }
    );
  }
}
