// Reusable candidate email templates, stored per company in Company.settings.emailTemplates.
// Merge fields like {{candidate_first_name}} are filled in when a recruiter picks a template.
// The branded email adds the greeting ("Dear ...") and the signature, so bodies hold only the message.

export const MAX_TEMPLATES = 30;
export const MAX_TEMPLATE_NAME = 60;
export const MAX_TEMPLATE_SUBJECT = 200;
export const MAX_TEMPLATE_BODY = 5000;

/** Stages a template can be suggested for when a candidate moves. */
export const TEMPLATE_STAGES = ["NEW", "SCREENING", "INTERVIEW", "OFFER", "HIRED", "REJECTED"] as const;
export type TemplateStage = (typeof TEMPLATE_STAGES)[number];

export interface MessageTemplate {
  id: string;
  name: string;
  /** Suggested automatically when a candidate moves into this stage */
  stage: TemplateStage | null;
  subject: string;
  body: string;
}

export interface MergeValues {
  candidateName: string;
  jobTitle: string;
  senderName: string;
  companyName: string;
}

export const MERGE_FIELDS: { token: string; label: string }[] = [
  { token: "{{candidate_first_name}}", label: "Candidate first name" },
  { token: "{{candidate_name}}", label: "Candidate full name" },
  { token: "{{job_title}}", label: "Job title" },
  { token: "{{sender_name}}", label: "Your name" },
  { token: "{{company_name}}", label: "Company name" },
];

export const DEFAULT_TEMPLATES: MessageTemplate[] = [
  {
    id: "default-screening",
    name: "Moving to screening",
    stage: "SCREENING",
    subject: "Your application for {{job_title}}",
    body: "Thanks for applying for the {{job_title}} role. Your application has moved to our screening stage, and we'll be in touch with next steps within a few days.",
  },
  {
    id: "default-interview",
    name: "Interview invitation",
    stage: "INTERVIEW",
    subject: "Interview for {{job_title}}",
    body: "We'd like to invite you to interview for the {{job_title}} role. Could you share a few times that work for you this week or next?",
  },
  {
    id: "default-offer",
    name: "Offer coming",
    stage: "OFFER",
    subject: "Good news about {{job_title}}",
    body: "We're excited to let you know we'd like to offer you the {{job_title}} role. We'll send the full offer details shortly, and I'm happy to talk through any questions.",
  },
  {
    id: "default-hired",
    name: "Welcome aboard",
    stage: "HIRED",
    subject: "Welcome to {{company_name}}",
    body: "Welcome to the team! We're thrilled you're joining as {{job_title}}. We'll be in touch soon with your first-day details.",
  },
  {
    id: "default-rejected",
    name: "Not moving forward",
    stage: "REJECTED",
    subject: "Your application for {{job_title}}",
    body: "Thank you for your interest in the {{job_title}} role and for the time you put into applying. After careful thought, we've decided to move forward with other candidates.\n\nWe'd be glad to see your application for future openings.",
  },
  {
    id: "default-checkin",
    name: "Quick check-in",
    stage: null,
    subject: "Following up on {{job_title}}",
    body: "Just a quick note to say we haven't forgotten about you. We're still reviewing applications for {{job_title}} and will update you soon.",
  },
];

export function renderTemplate(text: string, values: MergeValues): string {
  const firstName = values.candidateName.trim().split(/\s+/)[0] || values.candidateName;
  const map: Record<string, string> = {
    candidate_first_name: firstName,
    candidate_name: values.candidateName,
    job_title: values.jobTitle,
    sender_name: values.senderName,
    company_name: values.companyName,
  };
  // Unknown fields are left as typed so the recruiter can spot them
  return text.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (match, key: string) => map[key] ?? match);
}

function isStage(value: unknown): value is TemplateStage {
  return typeof value === "string" && (TEMPLATE_STAGES as readonly string[]).includes(value);
}

/** Reads templates out of Company.settings, falling back to the defaults. */
export function readTemplates(settings: unknown): MessageTemplate[] {
  if (!settings || typeof settings !== "object") return DEFAULT_TEMPLATES;
  const stored = (settings as { emailTemplates?: unknown }).emailTemplates;
  if (!Array.isArray(stored)) return DEFAULT_TEMPLATES;
  const result = validateTemplates(stored);
  return result.ok ? result.templates : DEFAULT_TEMPLATES;
}

export function templateForStage(templates: MessageTemplate[], stage: string): MessageTemplate | undefined {
  return templates.find((t) => t.stage === stage);
}

type ValidationResult = { ok: true; templates: MessageTemplate[] } | { ok: false; error: string };

export function validateTemplates(input: unknown): ValidationResult {
  if (!Array.isArray(input)) return { ok: false, error: "Templates must be a list" };
  if (input.length > MAX_TEMPLATES) return { ok: false, error: `Keep it to ${MAX_TEMPLATES} templates or fewer` };
  const seenIds = new Set<string>();
  const seenStages = new Set<string>();
  const templates: MessageTemplate[] = [];
  for (const raw of input) {
    if (!raw || typeof raw !== "object") return { ok: false, error: "Each template needs a name, subject and body" };
    const t = raw as Record<string, unknown>;
    const id = typeof t.id === "string" ? t.id.trim() : "";
    const name = typeof t.name === "string" ? t.name.trim() : "";
    const subject = typeof t.subject === "string" ? t.subject.trim() : "";
    const body = typeof t.body === "string" ? t.body.trim() : "";
    const stage = t.stage === null || t.stage === undefined || t.stage === "" ? null : t.stage;
    if (!id || seenIds.has(id)) return { ok: false, error: "Each template needs its own id" };
    if (!name || name.length > MAX_TEMPLATE_NAME) return { ok: false, error: `Template names must be 1 to ${MAX_TEMPLATE_NAME} characters` };
    if (!subject || subject.length > MAX_TEMPLATE_SUBJECT) return { ok: false, error: `"${name}" needs a subject under ${MAX_TEMPLATE_SUBJECT} characters` };
    if (!body || body.length > MAX_TEMPLATE_BODY) return { ok: false, error: `"${name}" needs a message under ${MAX_TEMPLATE_BODY} characters` };
    if (stage !== null && !isStage(stage)) return { ok: false, error: `"${name}" has an unknown stage` };
    if (stage !== null) {
      if (seenStages.has(stage)) return { ok: false, error: "Only one template can be suggested per stage" };
      seenStages.add(stage);
    }
    seenIds.add(id);
    templates.push({ id, name, stage, subject, body });
  }
  return { ok: true, templates };
}
