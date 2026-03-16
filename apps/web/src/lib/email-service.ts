import {
  generateInitialAcknowledgementEmail,
  generateInterviewConfirmedEmail,
  generateInterviewCancelledEmail,
  generateApplicationUpdateEmail,
  generateGeneralEmail,
} from "./email-templates";
import { sendEmail as sendMicrosoftEmail, EmailOptions } from "./microsoft-graph";
import prisma from "./db";
import { EmailTemplateType } from "@prisma/client";

// ============================================
// Types
// ============================================

export interface EmailRecipient {
  email: string;
  name?: string;
}

export interface EmailAttachment {
  name: string;
  contentType: string;
  contentBytes: string; // Base64 encoded
}

export interface SendEmailParams {
  userId: string; // The recruiter/user sending the email
  to: EmailRecipient | EmailRecipient[];
  cc?: EmailRecipient[];
  bcc?: EmailRecipient[];
  template: EmailTemplate;
  candidateId?: string;
  applicationId?: string;
  offerId?: string;
  attachments?: EmailAttachment[];
}

interface EmailTemplateBase {
  candidateName: string;
  jobTitle: string;
  companyName?: string;
  companyLogo?: string;
  senderName?: string;
}

export type EmailTemplate =
  | {
      type: "application-received";
      data: EmailTemplateBase & {
        applicationDate?: string;
        jobLocation?: string;
        nextSteps?: string;
      };
    }
  | {
      type: "interview-scheduled";
      data: EmailTemplateBase & {
        interviewDate: string;
        interviewTime: string;
        interviewDuration?: string;
        interviewType: "video" | "phone" | "in-person";
        interviewers?: string[];
        meetingLink?: string;
        meetingLocation?: string;
        additionalNotes?: string;
        calendarLink?: string;
      };
    }
  | {
      type: "rejection";
      data: EmailTemplateBase & {
        feedbackMessage?: string;
        encourageFutureApplications?: boolean;
        careerPageUrl?: string;
      };
    }
  | {
      type: "offer-letter";
      data: EmailTemplateBase & {
        offerDetails: {
          salary?: string;
          startDate?: string;
          responseDeadline?: string;
          benefits?: string;
          probationPeriod?: string;
          workingHours?: string;
          location?: string;
          reportingTo?: string;
          department?: string;
        };
        customMessage?: string;
        acceptOfferUrl?: string;
        declineOfferUrl?: string;
      };
    }
  | {
      type: "interview-cancelled";
      data: EmailTemplateBase & {
        interviewDate: string;
        interviewTime: string;
        interviewType: "video" | "phone" | "in-person";
        reason?: string;
      };
    };

// Map kebab-case template types to Prisma enum values
function mapTemplateTypeToPrisma(type: EmailTemplate["type"]): EmailTemplateType {
  const mapping: Partial<Record<EmailTemplate["type"], EmailTemplateType>> = {
    "application-received": "APPLICATION_RECEIVED",
    "interview-scheduled": "INTERVIEW_SCHEDULED",
    "rejection": "REJECTION",
    "offer-letter": "OFFER",
  };
  return mapping[type] || "GENERAL";
}

// ============================================
// Email Template Rendering
// ============================================

function getEmailSubject(template: EmailTemplate): string {
  switch (template.type) {
    case "application-received":
      return `Application Received - ${template.data.jobTitle}`;
    case "interview-scheduled":
      return `Interview Scheduled - ${template.data.jobTitle}`;
    case "interview-cancelled":
      return `Interview Cancelled - ${template.data.jobTitle}`;
    case "rejection":
      return `Application Update - ${template.data.jobTitle}`;
    case "offer-letter":
      return `Job Offer - ${template.data.jobTitle}`;
    default:
      return "Message from HR";
  }
}

function renderTemplate(template: EmailTemplate): string {
  const companyLogoUrl = template.data.companyLogo;
  const senderName = template.data.senderName;

  switch (template.type) {
    case "application-received":
      return generateInitialAcknowledgementEmail({
        candidateName: template.data.candidateName,
        candidateEmail: "",
        jobTitle: template.data.jobTitle,
        companyName: template.data.companyName,
        companyLogoUrl,
        senderName,
      });
    case "interview-scheduled":
      return generateInterviewConfirmedEmail({
        candidateName: template.data.candidateName,
        candidateEmail: "",
        jobTitle: template.data.jobTitle,
        interviewDate: template.data.interviewDate,
        interviewTime: template.data.interviewTime,
        interviewDuration: template.data.interviewDuration || "60 minutes",
        interviewType: template.data.interviewType === "video" ? "Video Call" :
                       template.data.interviewType === "phone" ? "Phone Call" : "In-Person",
        interviewerName: template.data.interviewers?.join(", ") || "Hiring Team",
        meetingUrl: template.data.meetingLink,
        location: template.data.meetingLocation,
        companyName: template.data.companyName,
        companyLogoUrl,
        senderName,
      });
    case "rejection":
      return generateApplicationUpdateEmail({
        candidateName: template.data.candidateName,
        candidateEmail: "",
        jobTitle: template.data.jobTitle,
        rejectionMessage: template.data.feedbackMessage,
        keepInTalentPool: template.data.encourageFutureApplications,
        companyName: template.data.companyName,
        companyLogoUrl,
        senderName,
      });
    case "offer-letter":
      return generateGeneralEmail({
        candidateName: template.data.candidateName,
        candidateEmail: "",
        jobTitle: template.data.jobTitle,
        companyName: template.data.companyName,
        companyLogoUrl,
        senderName,
        subject: `Job Offer - ${template.data.jobTitle}`,
        messageBody: template.data.customMessage ||
          `We are pleased to offer you the position of ${template.data.jobTitle}. ` +
          (template.data.offerDetails.salary ? `\n\nSalary: ${template.data.offerDetails.salary}` : "") +
          (template.data.offerDetails.startDate ? `\nStart Date: ${template.data.offerDetails.startDate}` : "") +
          (template.data.offerDetails.benefits ? `\nBenefits: ${template.data.offerDetails.benefits}` : ""),
      });
    case "interview-cancelled":
      return generateInterviewCancelledEmail({
        candidateName: template.data.candidateName,
        candidateEmail: "",
        jobTitle: template.data.jobTitle,
        interviewDate: template.data.interviewDate,
        interviewTime: template.data.interviewTime,
        interviewType: template.data.interviewType === "video" ? "Video Call" :
                       template.data.interviewType === "phone" ? "Phone Call" : "In-Person",
        reason: template.data.reason,
        companyName: template.data.companyName,
        companyLogoUrl,
        senderName,
      });
    default:
      throw new Error("Unknown email template type");
  }
}

// ============================================
// Email Sending
// ============================================

export async function sendTemplatedEmail(
  params: SendEmailParams
): Promise<{ success: boolean; emailLogId?: string; error?: string }> {
  const { userId, to, cc, bcc, template, candidateId, applicationId, attachments } = params;

  try {
    // Get the user's email address for logging
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { email: true },
    });

    if (!user) {
      return { success: false, error: "User not found" };
    }

    // Render the email template to HTML
    const htmlBody = renderTemplate(template);
    const subject = getEmailSubject(template);

    // Build recipient list
    const toEmails = Array.isArray(to) ? to.map((r) => r.email) : [to.email];
    const ccEmails = cc?.map((r) => r.email);
    const bccEmails = bcc?.map((r) => r.email);

    // Send via Microsoft Graph
    const emailOptions: EmailOptions = {
      to: toEmails,
      subject,
      htmlBody,
      cc: ccEmails,
      bcc: bccEmails,
      attachments,
    };

    const result = await sendMicrosoftEmail(userId, emailOptions);

    if (!result.success) {
      return { success: false, error: result.error };
    }

    // Log the email only if successfully sent
    const emailLog = await prisma.emailLog.create({
      data: {
        sentById: userId,
        senderEmail: user.email,
        candidateId: candidateId || null,
        applicationId: applicationId || null,
        templateType: mapTemplateTypeToPrisma(template.type),
        subject,
        body: htmlBody,
        recipientEmail: toEmails[0],
        ccEmails: ccEmails || [],
        bccEmails: bccEmails || [],
        microsoftMessageId: result.messageId,
      },
    });

    return { success: true, emailLogId: emailLog.id };
  } catch (error) {
    console.error("Send templated email error:", error);

    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to send email",
    };
  }
}

// ============================================
// Convenience Functions
// ============================================

export async function sendApplicationReceivedEmail(params: {
  userId: string;
  candidateEmail: string;
  candidateName: string;
  jobTitle: string;
  jobLocation?: string;
  companyName?: string;
  companyLogo?: string;
  applicationId?: string;
  candidateId?: string;
}): Promise<{ success: boolean; error?: string }> {
  return sendTemplatedEmail({
    userId: params.userId,
    to: { email: params.candidateEmail, name: params.candidateName },
    template: {
      type: "application-received",
      data: {
        candidateName: params.candidateName,
        jobTitle: params.jobTitle,
        jobLocation: params.jobLocation,
        companyName: params.companyName,
        companyLogo: params.companyLogo,
        applicationDate: new Date().toISOString(),
      },
    },
    candidateId: params.candidateId,
    applicationId: params.applicationId,
  });
}

export async function sendInterviewScheduledEmail(params: {
  userId: string;
  candidateEmail: string;
  candidateName: string;
  jobTitle: string;
  interviewDate: string;
  interviewTime: string;
  interviewDuration?: string;
  interviewType: "video" | "phone" | "in-person";
  interviewers?: string[];
  meetingLink?: string;
  meetingLocation?: string;
  additionalNotes?: string;
  companyName?: string;
  companyLogo?: string;
  applicationId?: string;
  candidateId?: string;
  attachments?: EmailAttachment[];
}): Promise<{ success: boolean; error?: string }> {
  return sendTemplatedEmail({
    userId: params.userId,
    to: { email: params.candidateEmail, name: params.candidateName },
    template: {
      type: "interview-scheduled",
      data: {
        candidateName: params.candidateName,
        jobTitle: params.jobTitle,
        interviewDate: params.interviewDate,
        interviewTime: params.interviewTime,
        interviewDuration: params.interviewDuration,
        interviewType: params.interviewType,
        interviewers: params.interviewers,
        meetingLink: params.meetingLink,
        meetingLocation: params.meetingLocation,
        additionalNotes: params.additionalNotes,
        companyName: params.companyName,
        companyLogo: params.companyLogo,
      },
    },
    candidateId: params.candidateId,
    applicationId: params.applicationId,
    attachments: params.attachments,
  });
}

export async function sendRejectionEmail(params: {
  userId: string;
  senderName?: string;
  candidateEmail: string;
  candidateName: string;
  jobTitle: string;
  feedbackMessage?: string;
  encourageFutureApplications?: boolean;
  careerPageUrl?: string;
  companyName?: string;
  companyLogo?: string;
  applicationId?: string;
  candidateId?: string;
}): Promise<{ success: boolean; error?: string }> {
  return sendTemplatedEmail({
    userId: params.userId,
    to: { email: params.candidateEmail, name: params.candidateName },
    template: {
      type: "rejection",
      data: {
        candidateName: params.candidateName,
        jobTitle: params.jobTitle,
        senderName: params.senderName,
        feedbackMessage: params.feedbackMessage,
        encourageFutureApplications: params.encourageFutureApplications ?? true,
        careerPageUrl: params.careerPageUrl,
        companyName: params.companyName,
        companyLogo: params.companyLogo,
      },
    },
    candidateId: params.candidateId,
    applicationId: params.applicationId,
  });
}

export async function sendOfferLetterEmail(params: {
  userId: string;
  candidateEmail: string;
  candidateName: string;
  jobTitle: string;
  offerDetails: {
    salary?: string;
    startDate?: string;
    responseDeadline?: string;
    benefits?: string;
    probationPeriod?: string;
    workingHours?: string;
    location?: string;
    reportingTo?: string;
    department?: string;
  };
  customMessage?: string;
  acceptOfferUrl?: string;
  declineOfferUrl?: string;
  companyName?: string;
  companyLogo?: string;
  offerId?: string;
  applicationId?: string;
  candidateId?: string;
}): Promise<{ success: boolean; error?: string }> {
  return sendTemplatedEmail({
    userId: params.userId,
    to: { email: params.candidateEmail, name: params.candidateName },
    template: {
      type: "offer-letter",
      data: {
        candidateName: params.candidateName,
        jobTitle: params.jobTitle,
        offerDetails: params.offerDetails,
        customMessage: params.customMessage,
        acceptOfferUrl: params.acceptOfferUrl,
        declineOfferUrl: params.declineOfferUrl,
        companyName: params.companyName,
        companyLogo: params.companyLogo,
      },
    },
    candidateId: params.candidateId,
    applicationId: params.applicationId,
    offerId: params.offerId,
  });
}

export async function sendInterviewCancelledEmail(params: {
  userId: string;
  candidateEmail: string;
  candidateName: string;
  jobTitle: string;
  interviewDate: string;
  interviewTime: string;
  interviewType: "video" | "phone" | "in-person";
  reason?: string;
  companyName?: string;
  companyLogo?: string;
  applicationId?: string;
  candidateId?: string;
}): Promise<{ success: boolean; error?: string }> {
  return sendTemplatedEmail({
    userId: params.userId,
    to: { email: params.candidateEmail, name: params.candidateName },
    template: {
      type: "interview-cancelled",
      data: {
        candidateName: params.candidateName,
        jobTitle: params.jobTitle,
        interviewDate: params.interviewDate,
        interviewTime: params.interviewTime,
        interviewType: params.interviewType,
        reason: params.reason,
        companyName: params.companyName,
        companyLogo: params.companyLogo,
      },
    },
    candidateId: params.candidateId,
    applicationId: params.applicationId,
  });
}
