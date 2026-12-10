import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getThreadMessages, replyToMessage, sendEmail as sendMicrosoftEmail, EmailOptions } from "@/lib/microsoft-graph";
import type { ThreadMessage, ThreadResult } from "@/lib/microsoft-graph";
import { generateGeneralEmail } from "@/lib/email-templates";
import { memDelete, memGet, memSet } from "@/lib/memory-cache";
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

const MAX_THREADS_LOOKED_UP = 20;
const LOGO_PATH = "/brand/securemax-logo.png";
const REPLY_COMPANY_FALLBACK = "SecureMax";
const THREAD_CACHE_SECONDS = 30;
const threadKey = (logId: string) => `email_thread:${logId}`;

/** A short per-instance cache, so switching tabs doesn't ask Outlook again every time. */
async function cachedThread(logId: string, load: () => Promise<ThreadResult>): Promise<ThreadResult> {
  const hit = memGet<ThreadResult>(threadKey(logId));
  if (hit) return hit;
  try {
    const result = await load();
    if (result.ok) memSet(threadKey(logId), result, THREAD_CACHE_SECONDS);
    return result;
  } catch (error) {
    console.error("Couldn't load email thread:", error);
    return { ok: false, reason: "error" };
  }
}

function toReply(m: ThreadMessage, candidateAddress: string) {
  const isFromCandidate = m.fromAddress === candidateAddress;
  return {
    id: m.id,
    type: isFromCandidate ? ("received" as const) : ("sent" as const),
    subject: m.subject,
    body: m.bodyHtml,
    bodyPreview: m.bodyPreview,
    from: m.fromAddress,
    fromName: m.fromName,
    sentAt: m.sentAt,
    isFromCandidate,
    isRead: m.isRead,
    hasAttachments: m.hasAttachments,
  };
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

    // Replies live in the sender's Outlook. Look up the most recent threads, in parallel.
    const threads = await Promise.all(
      emailLogs.map((log, i) =>
        i < MAX_THREADS_LOOKED_UP && log.sentBy
          ? cachedThread(log.id, () =>
              getThreadMessages(log.sentById, { key: log.id, subject: log.subject, recipient: log.recipientEmail, sentAt: log.sentAt })
            )
          : Promise.resolve<ThreadResult>({ ok: false, reason: "not-found" })
      )
    );
    const repliesNeedReconnect = threads.some((t) => !t.ok && t.reason === "no-permission");

    // Shape each log the way the communication tab reads it, with its replies underneath
    const communications = emailLogs.map((log, i) => {
      const thread = threads[i];
      const candidateAddress = log.recipientEmail.toLowerCase();
      const replies = thread.ok ? thread.messages.map((m) => toReply(m, candidateAddress)) : [];
      const last = replies[replies.length - 1];
      return {
        ...log,
        type: "sent" as const,
        isFromCandidate: false,
        sentFromApp: true,
        from: log.senderEmail,
        fromName: log.sentBy?.fullName ?? log.senderEmail,
        to: log.recipientEmail,
        replies,
        // The candidate spoke last, so it's on us
        awaitingReply: !!last?.isFromCandidate,
        // Replies can only go out from the mailbox the thread lives in
        canReplyInThread: log.sentById === user.id,
        lastActivityAt: last?.sentAt ?? log.sentAt.toISOString(),
      };
    });
    communications.sort((a, b) => b.lastActivityAt.localeCompare(a.lastActivityAt));

    // Check if Microsoft Graph is connected for the current user
    const microsoftConnected = user.microsoftConnected ?? false;

    return NextResponse.json({
      success: true,
      data: {
        communications,
        microsoftConnected,
        repliesNeedReconnect,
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

    // A reply inside an existing thread: goes out from Outlook as a real reply, so it stays one conversation
    if (typeof body.replyToMessageId === "string" && typeof body.threadLogId === "string") {
      if (typeof content !== "string" || !content.trim()) {
        return NextResponse.json({ success: false, error: "Write a reply first" }, { status: 400 });
      }
      const log = await prisma.emailLog.findFirst({
        where: { id: body.threadLogId, applicationId, application: { job: { companyId: user.companyId } } },
        select: {
          id: true,
          subject: true,
          sentById: true,
          sentBy: { select: { fullName: true } },
          application: {
            select: {
              candidate: { select: { fullName: true } },
              guestApplicant: { select: { fullName: true } },
              job: { select: { title: true, company: { select: { name: true } } } },
            },
          },
        },
      });
      if (!log) return NextResponse.json({ success: false, error: "Email not found" }, { status: 404 });
      if (log.sentById !== user.id) {
        return NextResponse.json(
          { success: false, error: `This conversation is in ${log.sentBy.fullName}'s mailbox, so only they can reply in it.` },
          { status: 403 }
        );
      }
      // Same branded letter as a first email: logo, greeting, signature and footer
      const app = log.application;
      const replyHtml = generateGeneralEmail({
        candidateName: app?.candidate?.fullName ?? app?.guestApplicant?.fullName ?? "Candidate",
        candidateEmail: "",
        jobTitle: app?.job.title ?? "",
        companyName: app?.job.company.name ?? REPLY_COMPANY_FALLBACK,
        companyLogoUrl: `${new URL(request.url).origin}${LOGO_PATH}`,
        senderName: user.fullName,
        senderTitle: "Talent Acquisition",
        subject: log.subject.replace(/^(re:\s*)+/i, ""),
        messageBody: content.trim(),
      });
      const sent = await replyToMessage(user.id, body.replyToMessageId, replyHtml);
      if (!sent.success) {
        return NextResponse.json({ success: false, error: sent.error || "Couldn't send the reply" }, { status: 502 });
      }
      memDelete(threadKey(log.id));
      await prisma.activity.create({
        data: {
          applicationId,
          userId: user.id,
          action: "EMAIL_SENT",
          entityType: "APPLICATION",
          entityId: applicationId,
          metadata: { emailLogId: log.id, reply: true },
        },
      });
      return NextResponse.json({ success: true, message: "Reply sent" });
    }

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
