/**
 * Drafts a full job from a rough JD: a pasted note, a couple of lines, or the text of a JD file.
 * Uses Groq's OpenAI-compatible chat API with JSON output, like the AI match.
 */

import { AiNotConfiguredError } from "@/lib/ai-match";
import { BENEFIT_OPTIONS, CURRENCY_VALUES, DEPARTMENTS, EMPLOYMENT_TYPE_VALUES } from "@/lib/job-options";

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const DEFAULT_MODEL = "llama-3.3-70b-versatile";
const REQUEST_TIMEOUT_MS = 45_000;
export const MIN_JD_CHARS = 15;
const MAX_JD_CHARS = 15_000;
const MAX_TITLE_CHARS = 120;
const MAX_DESCRIPTION_CHARS = 4_000;
const MAX_ITEM_CHARS = 200;
const MAX_LIST_ITEMS = 10;

export interface JobDraft {
  title: string;
  department: string;
  employmentType: string;
  location: string;
  salaryCurrency: string;
  salaryMin: string;
  salaryMax: string;
  description: string;
  requirements: string[];
  requiredSkills: string[];
  preferredSkills: string[];
  benefits: string[];
}

const SYSTEM_PROMPT = `You write job posts for a careers site. You get a rough job description: it may be a full JD, or only a line or two.
Turn it into a complete, well written job post. Where the input is thin, fill in the description, requirements and skills with what is normal for that role and level.
Never invent facts the company must decide: leave location, salary and benefits empty unless the input states them.
Write in plain, warm, professional English. No emojis, no markdown symbols, no headings inside the description.
Reply with JSON only, in this exact shape:
{"title":"job title",
"department":"one of: ${DEPARTMENTS.join(", ")}; or a short new name if none fit",
"employmentType":"one of: ${EMPLOYMENT_TYPE_VALUES.join(", ")} (FULL_TIME if not stated)",
"location":"city and country if stated, else empty",
"salaryCurrency":"one of: ${CURRENCY_VALUES.join(", ")} if a salary is stated, else empty",
"salaryMin":number or null (monthly, only if stated),"salaryMax":number or null (monthly, only if stated),
"description":"2 to 3 short paragraphs separated by a blank line: the role, what they will do, and the team",
"requirements":["4 to 7 short lines on experience and qualifications"],
"requiredSkills":["3 to 8 must-have skills, a few words each"],
"preferredSkills":["0 to 6 nice-to-have skills"],
"benefits":["only benefits the input states; use these names where they match: ${BENEFIT_OPTIONS.join(", ")}"]}`;

interface GroqResponse {
  choices?: { message?: { content?: string } }[];
  error?: { message?: string };
}

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function list(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of value) {
    if (typeof v !== "string") continue;
    const item = v.trim().replace(/^(?:[-•*]\s*|\d+[.)]\s+)/, "").slice(0, MAX_ITEM_CHARS);
    const key = item.toLowerCase();
    if (item && !seen.has(key)) {
      seen.add(key);
      out.push(item);
    }
  }
  return out.slice(0, MAX_LIST_ITEMS);
}

function money(value: unknown): string {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) && n > 0 ? String(Math.round(n)) : "";
}

/** Matches a known name case-insensitively, so "cybersecurity" lands on "Cyber Security". */
function canonical(value: string, known: string[]): string {
  const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  return known.find((k) => squash(k) === squash(value)) ?? value;
}

export async function draftJob(rawJd: string): Promise<JobDraft> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new AiNotConfiguredError();

  const res = await fetch(GROQ_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    body: JSON.stringify({
      model: process.env.GROQ_MODEL || DEFAULT_MODEL,
      temperature: 0.4,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: rawJd.slice(0, MAX_JD_CHARS) },
      ],
    }),
  });

  const body = (await res.json().catch(() => ({}))) as GroqResponse;
  if (!res.ok) throw new Error(body.error?.message || `AI service returned ${res.status}`);
  const content = body.choices?.[0]?.message?.content;
  if (!content) throw new Error("AI service returned an empty answer");

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(content) as Record<string, unknown>;
  } catch {
    throw new Error("AI service returned an answer we could not read");
  }

  const employmentType = text(parsed.employmentType, 20).toUpperCase();
  const salaryMin = money(parsed.salaryMin);
  const salaryMax = money(parsed.salaryMax);
  const currency = text(parsed.salaryCurrency, 3).toUpperCase();
  return {
    title: text(parsed.title, MAX_TITLE_CHARS),
    department: canonical(text(parsed.department, MAX_TITLE_CHARS), DEPARTMENTS),
    employmentType: EMPLOYMENT_TYPE_VALUES.includes(employmentType) ? employmentType : "FULL_TIME",
    location: text(parsed.location, MAX_TITLE_CHARS),
    salaryCurrency: CURRENCY_VALUES.includes(currency) ? currency : "SAR",
    salaryMin,
    salaryMax,
    description: text(parsed.description, MAX_DESCRIPTION_CHARS),
    requirements: list(parsed.requirements),
    requiredSkills: list(parsed.requiredSkills),
    preferredSkills: list(parsed.preferredSkills),
    benefits: list(parsed.benefits).map((b) => canonical(b, BENEFIT_OPTIONS)),
  };
}
