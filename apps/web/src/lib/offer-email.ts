/**
 * Offer email: sent from the recruiter's Microsoft mailbox when connected,
 * otherwise from the system email address with replies going to the recruiter.
 */
import {
  emailButton,
  emailDetails,
  emailHeading,
  emailSignature,
  emailText,
  getEmailWrapper,
} from "@apex-talent/utils/email";
import { sendCandidateEmail } from "./candidate-mail";
import { escapeHtml } from "./email-templates";
import { formatWorkingHours } from "./working-hours";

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
  workingHours: string | null;
  benefitsSummary: string | null;
  additionalNotes: string | null;
}

/** Makes clear that accepting here is a first yes, with the signed paperwork still to come. */
export const FIRST_CHECK_NOTE =
  "This is a first check that you're happy with these terms. Once you accept, we'll follow up with the formal offer letter to sign and the other joining steps.";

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
  if (d.salary) rows.push(["Monthly salary", `${escapeHtml(formatSalary(d.salary, d.currency))} per month`]);
  if (d.startDate) rows.push(["Start date", formatDate(d.startDate)]);
  if (d.workLocation) rows.push(["Location", escapeHtml(d.workLocation)]);
  if (d.workingHours) rows.push(["Working hours", escapeHtml(formatWorkingHours(d.workingHours))]);
  if (d.benefitsSummary) rows.push(["Benefits", escapeHtml(d.benefitsSummary).replace(/\n/g, "<br>")]);

  const portalUrl = `${(process.env.NEXT_PUBLIC_CAREERS_URL || "http://localhost:3001").replace(/\/$/, "")}/portal`;
  const deadline = `${
    d.acceptanceDeadline
      ? emailText(`Please let us know your decision by <strong style="color: #0b0b0f;">${formatDate(d.acceptanceDeadline)}</strong>. Accept or decline in your candidate portal, or reply to this email with any questions.`)
      : emailText("Accept or decline in your candidate portal, or reply to this email with any questions.")
  }${emailButton("Answer in your portal", portalUrl)}`;

  const notes = d.additionalNotes ? emailText(escapeHtml(d.additionalNotes).replace(/\n/g, "<br>")) : "";

  const content = `
    ${emailHeading("Congratulations, you have an offer")}
    ${emailText(`Dear ${escapeHtml(d.candidateName)},`)}
    ${emailText(`We're delighted to offer you the position of <strong style="color: #0b0b0f;">${escapeHtml(d.jobTitle)}</strong> at ${escapeHtml(d.companyName)}. Here are the details:`)}
    ${emailDetails(rows, { title: "Your offer" })}
    ${emailText(FIRST_CHECK_NOTE)}
    ${notes}
    ${deadline}
    ${emailSignature(escapeHtml(d.senderName), escapeHtml(d.companyName))}
  `;

  return getEmailWrapper(content, escapeHtml(offerSubject(d)), {
    portalType: "candidate",
    companyName: escapeHtml(d.companyName),
    preheader: `Your offer for ${escapeHtml(d.jobTitle)}`,
    footerText: "You're receiving this about your job application.",
  });
}

/** Sends the offer. Returns how it was sent so the caller can log it. */
export async function deliverOfferEmail(params: {
  userId: string;
  to: string;
  subject: string;
  html: string;
}): Promise<{ via: "microsoft" | "system"; messageId?: string }> {
  // System email goes under the recruiter's name with replies to them, so "reply to this email" works
  const result = await sendCandidateEmail(params.userId, { to: params.to, subject: params.subject, htmlBody: params.html });
  if (!result.success || !result.via) throw new Error(result.error || "Offer email failed");
  return { via: result.via, messageId: result.messageId };
}
