/**
 * Every email to a candidate goes through here.
 * It goes out from the sender's own Microsoft mailbox when it is connected, so it
 * lands in their Sent Items. Otherwise it goes from the system address, under the
 * sender's name, with replies going straight back to the sender.
 */
import prisma from "@/lib/db";
import { sendEmail as sendSystemEmail } from "@apex-talent/utils/email";
import { sendEmail as sendMicrosoftEmail } from "./microsoft-graph";
import type { EmailOptions } from "./microsoft-graph";

export interface CandidateMailResult {
  success: boolean;
  via?: "microsoft" | "system";
  messageId?: string;
  error?: string;
}

const SYSTEM_SENDER_SUFFIX = "SecureMax";

export async function sendCandidateEmail(userId: string, options: EmailOptions): Promise<CandidateMailResult> {
  const sender = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true, fullName: true, microsoftConnected: true },
  });
  if (!sender) return { success: false, error: "User not found" };

  if (sender.microsoftConnected) {
    const viaMicrosoft = await sendMicrosoftEmail(userId, options);
    if (viaMicrosoft.success) return { success: true, via: "microsoft", messageId: viaMicrosoft.messageId };
    // The mailbox may have been disconnected or its sign-in expired: fall through to the system address
    console.error("Microsoft send failed, using system email:", viaMicrosoft.error);
  }

  try {
    await sendSystemEmail({
      to: options.to,
      subject: options.subject,
      html: options.htmlBody,
      cc: options.cc,
      bcc: options.bcc,
      attachments: options.attachments,
      fromName: `${sender.fullName}, ${SYSTEM_SENDER_SUFFIX}`,
      replyTo: sender.email,
    });
    return { success: true, via: "system" };
  } catch (err) {
    console.error("System email failed:", err);
    return { success: false, error: "The email couldn't be sent. Please try again." };
  }
}
