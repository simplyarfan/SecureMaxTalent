import {
  generateInterviewConfirmedEmail,
  generateInterviewRescheduledEmail,
  generateInterviewCancelledEmail,
  generateApplicationUpdateEmail,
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

export type InterviewMode = "video" | "phone" | "in-person";

interface SendEmailParams {
  userId: string; // The recruiter/user sending the email
  to: EmailRecipient | EmailRecipient[];
  cc?: EmailRecipient[];
  bcc?: EmailRecipient[];
  template: EmailTemplate;
  candidateId?: string;
  applicationId?: string;
  attachments?: EmailAttachment[];
}

interface EmailTemplateBase {
  candidateName: string;
  jobTitle: string;
  companyName?: string;
  companyLogo?: string;
  senderName?: string;
}

interface InterviewDetails {
  interviewDate: string;
  interviewTime: string;
  interviewDuration?: string;
  interviewType: InterviewMode;
  interviewers?: string[];
  meetingLink?: string;
  meetingLocation?: string;
}

type EmailTemplate =
  | { type: "interview-scheduled"; data: EmailTemplateBase & InterviewDetails }
  | {
      type: "interview-rescheduled";
      data: EmailTemplateBase &
        InterviewDetails & { previousDate: string; previousTime: string; reason?: string };
    }
  | {
      type: "interview-cancelled";
      data: EmailTemplateBase & {
        interviewDate: string;
        interviewTime: string;
        interviewType: InterviewMode;
        reason?: string;
      };
    }
  | {
      type: "rejection";
      data: EmailTemplateBase & {
        feedbackMessage?: string;
        encourageFutureApplications?: boolean;
      };
    };

// Map template types to the EmailLog enum
const TEMPLATE_LOG_TYPE: Record<EmailTemplate["type"], EmailTemplateType> = {
  "interview-scheduled": "INTERVIEW_SCHEDULED",
  "interview-rescheduled": "INTERVIEW_SCHEDULED",
  "interview-cancelled": "GENERAL",
  rejection: "REJECTION",
};

const INTERVIEW_MODE_LABEL: Record<InterviewMode, string> = {
  video: "Video Call",
  phone: "Phone Call",
  "in-person": "In-Person",
};

// ============================================
// Template Rendering
// ============================================

/** Names, notes and reasons come from people (including public applicants), so escape them for HTML */
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeData<T extends object>(data: T): T {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
    if (typeof value === "string") out[key] = escapeHtml(value);
    else if (Array.isArray(value)) out[key] = value.map((v) => (typeof v === "string" ? escapeHtml(v) : v));
    else out[key] = value;
  }
  return out as T;
}

function getEmailSubject(template: EmailTemplate): string {
  switch (template.type) {
    case "interview-scheduled":
      return `Interview Scheduled - ${template.data.jobTitle}`;
    case "interview-rescheduled":
      return `Interview Rescheduled - ${template.data.jobTitle}`;
    case "interview-cancelled":
      return `Interview Cancelled - ${template.data.jobTitle}`;
    case "rejection":
      return `Application Update - ${template.data.jobTitle}`;
  }
}

function renderTemplate(template: EmailTemplate): string {
  const base = {
    candidateEmail: "",
    companyLogoUrl: template.data.companyLogo,
  };

  switch (template.type) {
    case "interview-scheduled": {
      const d = escapeData(template.data);
      return generateInterviewConfirmedEmail({
        ...base,
        ...d,
        interviewDuration: d.interviewDuration || "60 minutes",
        interviewType: INTERVIEW_MODE_LABEL[d.interviewType],
        interviewerName: d.interviewers?.join(", ") || "Hiring Team",
        meetingUrl: d.meetingLink,
        location: d.meetingLocation,
      });
    }
    case "interview-rescheduled": {
      const d = escapeData(template.data);
      return generateInterviewRescheduledEmail({
        ...base,
        ...d,
        interviewDuration: d.interviewDuration || "60 minutes",
        interviewType: INTERVIEW_MODE_LABEL[d.interviewType],
        interviewerName: d.interviewers?.join(", ") || "Hiring Team",
        meetingUrl: d.meetingLink,
        location: d.meetingLocation,
      });
    }
    case "interview-cancelled": {
      const d = escapeData(template.data);
      return generateInterviewCancelledEmail({
        ...base,
        ...d,
        interviewType: INTERVIEW_MODE_LABEL[d.interviewType],
      });
    }
    case "rejection": {
      const d = escapeData(template.data);
      return generateApplicationUpdateEmail({
        ...base,
        ...d,
        rejectionMessage: d.feedbackMessage,
        keepInTalentPool: d.encourageFutureApplications,
      });
    }
  }
}

// ============================================
// Email Sending
// ============================================

async function sendTemplatedEmail(
  params: SendEmailParams
): Promise<{ success: boolean; emailLogId?: string; error?: string }> {
  const { userId, to, cc, bcc, template, candidateId, applicationId, attachments } = params;

  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { email: true },
    });

    if (!user) {
      return { success: false, error: "User not found" };
    }

    const htmlBody = renderTemplate(template);
    const subject = getEmailSubject(template);

    const toEmails = Array.isArray(to) ? to.map((r) => r.email) : [to.email];
    const ccEmails = cc?.map((r) => r.email);
    const bccEmails = bcc?.map((r) => r.email);

    const emailOptions: EmailOptions = {
      to: toEmails,
      subject,
      htmlBody,
      cc: ccEmails,
      bcc: bccEmails,
      attachments,
    };

    // Candidate emails go out from the recruiter's own Microsoft 365 mailbox
    const result = await sendMicrosoftEmail(userId, emailOptions);

    if (!result.success) {
      return { success: false, error: result.error };
    }

    const emailLog = await prisma.emailLog.create({
      data: {
        sentById: userId,
        senderEmail: user.email,
        candidateId: candidateId || null,
        applicationId: applicationId || null,
        templateType: TEMPLATE_LOG_TYPE[template.type],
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

interface CandidateEmailParams {
  userId: string;
  candidateEmail: string;
  candidateName: string;
  jobTitle: string;
  companyName?: string;
  companyLogo?: string;
  applicationId?: string;
  candidateId?: string;
  ccEmails?: string[];
  bccEmails?: string[];
  attachments?: EmailAttachment[];
}

function envelope(params: CandidateEmailParams) {
  return {
    userId: params.userId,
    to: { email: params.candidateEmail, name: params.candidateName },
    cc: params.ccEmails?.map((email) => ({ email })),
    bcc: params.bccEmails?.map((email) => ({ email })),
    candidateId: params.candidateId,
    applicationId: params.applicationId,
    attachments: params.attachments,
  };
}

function baseData(params: CandidateEmailParams): EmailTemplateBase {
  return {
    candidateName: params.candidateName,
    jobTitle: params.jobTitle,
    companyName: params.companyName,
    companyLogo: params.companyLogo,
  };
}

export async function sendInterviewScheduledEmail(
  params: CandidateEmailParams & InterviewDetails
): Promise<{ success: boolean; error?: string }> {
  return sendTemplatedEmail({
    ...envelope(params),
    template: {
      type: "interview-scheduled",
      data: {
        ...baseData(params),
        interviewDate: params.interviewDate,
        interviewTime: params.interviewTime,
        interviewDuration: params.interviewDuration,
        interviewType: params.interviewType,
        interviewers: params.interviewers,
        meetingLink: params.meetingLink,
        meetingLocation: params.meetingLocation,
      },
    },
  });
}

export async function sendInterviewRescheduledEmail(
  params: CandidateEmailParams &
    InterviewDetails & { previousDate: string; previousTime: string; reason?: string }
): Promise<{ success: boolean; error?: string }> {
  return sendTemplatedEmail({
    ...envelope(params),
    template: {
      type: "interview-rescheduled",
      data: {
        ...baseData(params),
        interviewDate: params.interviewDate,
        interviewTime: params.interviewTime,
        interviewDuration: params.interviewDuration,
        interviewType: params.interviewType,
        interviewers: params.interviewers,
        meetingLink: params.meetingLink,
        meetingLocation: params.meetingLocation,
        previousDate: params.previousDate,
        previousTime: params.previousTime,
        reason: params.reason,
      },
    },
  });
}

export async function sendInterviewCancelledEmail(
  params: CandidateEmailParams & {
    interviewDate: string;
    interviewTime: string;
    interviewType: InterviewMode;
    reason?: string;
  }
): Promise<{ success: boolean; error?: string }> {
  return sendTemplatedEmail({
    ...envelope(params),
    template: {
      type: "interview-cancelled",
      data: {
        ...baseData(params),
        interviewDate: params.interviewDate,
        interviewTime: params.interviewTime,
        interviewType: params.interviewType,
        reason: params.reason,
      },
    },
  });
}

export async function sendRejectionEmail(
  params: CandidateEmailParams & {
    senderName?: string;
    feedbackMessage?: string;
    encourageFutureApplications?: boolean;
  }
): Promise<{ success: boolean; error?: string }> {
  return sendTemplatedEmail({
    ...envelope(params),
    template: {
      type: "rejection",
      data: {
        ...baseData(params),
        senderName: params.senderName,
        feedbackMessage: params.feedbackMessage,
        encourageFutureApplications: params.encourageFutureApplications ?? true,
      },
    },
  });
}

/** The exact rejection email a candidate would get, for showing before it is sent. */
export function previewRejectionEmail(params: {
  candidateName: string;
  jobTitle: string;
  companyName?: string;
  companyLogo?: string;
}): { subject: string; html: string } {
  const template: EmailTemplate = {
    type: "rejection",
    data: { ...params, encourageFutureApplications: true },
  };
  return { subject: getEmailSubject(template), html: renderTemplate(template) };
}
