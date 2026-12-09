/**
 * Offer email: sent from the recruiter's Microsoft mailbox when connected,
 * otherwise from the system email address.
 */
import { getEmailWrapper, createSignature, sendEmail as sendSystemEmail } from "@apex-talent/utils/email";
import { sendEmail as sendMicrosoftEmail } from "./microsoft-graph";
import { escapeHtml } from "./email-templates";

export interface OfferEmailDetails {
  candidateName: string;
  jobTitle: string;
  companyName: string;
  senderName: string;
  salary: string | null;
  currency: string;
  startDate: Date | null;
  acceptanceDeadline: Date | null;
  workLocation: string | null;
  benefitsSummary: string | null;
  additionalNotes: string | null;
}

function formatDate(date: Date): string {
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

function formatSalary(amount: string, currency: string): string {
  const n = Number(amount);
  if (!Number.isFinite(n)) return `${currency} ${amount}`;
  return `${currency} ${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
}

export function offerSubject(d: Pick<OfferEmailDetails, "jobTitle" | "companyName">): string {
  return `Your offer from ${d.companyName}: ${d.jobTitle}`;
}

export function renderOfferEmail(d: OfferEmailDetails): string {
  const rows: [string, string][] = [];
  rows.push(["Role", escapeHtml(d.jobTitle)]);
  if (d.salary) rows.push(["Salary", escapeHtml(formatSalary(d.salary, d.currency))]);
  if (d.startDate) rows.push(["Start date", formatDate(d.startDate)]);
  if (d.workLocation) rows.push(["Location", escapeHtml(d.workLocation)]);
  if (d.benefitsSummary) rows.push(["Benefits", escapeHtml(d.benefitsSummary).replace(/\n/g, "<br>")]);

  const table = rows
    .map(
      ([label, value]) => `
      <tr>
        <td style="padding: 10px 0; color: #5c5c66; font-size: 14px; width: 120px; vertical-align: top;">${label}</td>
        <td style="padding: 10px 0; color: #0b0b0f; font-size: 15px; font-weight: 500;">${value}</td>
      </tr>`
    )
    .join("");

  const deadline = d.acceptanceDeadline
    ? `<p style="margin: 20px 0 0; color: #3a3a42; font-size: 15px; line-height: 1.6;">Please let us know your decision by <strong>${formatDate(d.acceptanceDeadline)}</strong>. You can simply reply to this email.</p>`
    : `<p style="margin: 20px 0 0; color: #3a3a42; font-size: 15px; line-height: 1.6;">You can reply to this email with your decision or any questions.</p>`;

  const notes = d.additionalNotes
    ? `<p style="margin: 16px 0 0; color: #3a3a42; font-size: 15px; line-height: 1.6;">${escapeHtml(d.additionalNotes).replace(/\n/g, "<br>")}</p>`
    : "";

  const content = `
    <p style="margin: 0 0 16px; color: #0b0b0f; font-size: 16px;">Dear ${escapeHtml(d.candidateName)},</p>
    <p style="margin: 0 0 20px; color: #3a3a42; font-size: 15px; line-height: 1.6;">
      We're delighted to offer you the position of <strong>${escapeHtml(d.jobTitle)}</strong> at ${escapeHtml(d.companyName)}.
      Here are the details:
    </p>
    <table role="presentation" style="width: 100%; border-collapse: collapse; border-top: 1px solid #e2e2e6; border-bottom: 1px solid #e2e2e6;">
      ${table}
    </table>
    ${notes}
    ${deadline}
    ${createSignature(escapeHtml(d.senderName), escapeHtml(d.companyName))}
  `;

  return getEmailWrapper(content, escapeHtml(offerSubject(d)), {
    portalType: "candidate",
    companyName: escapeHtml(d.companyName),
  });
}

/** Sends the offer. Returns how it was sent so the caller can log it. */
export async function deliverOfferEmail(params: {
  userId: string;
  to: string;
  subject: string;
  html: string;
}): Promise<{ via: "microsoft" | "system"; messageId?: string }> {
  const viaMicrosoft = await sendMicrosoftEmail(params.userId, {
    to: params.to,
    subject: params.subject,
    htmlBody: params.html,
  });
  if (viaMicrosoft.success) return { via: "microsoft", messageId: viaMicrosoft.messageId };

  // Not connected to Microsoft: fall back to the system address
  await sendSystemEmail({ to: params.to, subject: params.subject, html: params.html });
  return { via: "system" };
}
