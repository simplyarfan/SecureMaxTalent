/**
 * AI match: compares a candidate's CV with a job and returns a short summary.
 * Uses Groq's OpenAI-compatible chat API with JSON output.
 */

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
// Production model on Groq; override with GROQ_MODEL if Groq retires it
const DEFAULT_MODEL = "llama-3.3-70b-versatile";
const REQUEST_TIMEOUT_MS = 30_000;
// Keep the prompt well inside the model's context window
const MAX_PROFILE_CHARS = 12_000;
const MAX_JOB_CHARS = 6_000;
const MAX_LIST_ITEMS = 10;

export interface MatchInput {
  job: {
    title: string;
    description: string;
    requirements: string[];
    requiredSkills: string[];
    preferredSkills: string[];
  };
  /** Plain-text candidate profile built from the CV and profile fields */
  profile: string;
}

export interface MatchResult {
  overallScore: number;
  overallLabel: string;
  skillsScore: number;
  experienceScore: number;
  educationScore: number;
  summary: string;
  strengths: string[];
  gaps: string[];
}

export class AiNotConfiguredError extends Error {
  constructor() {
    super("AI matching is not set up. An admin needs to add GROQ_API_KEY.");
  }
}

export function isAiConfigured(): boolean {
  return Boolean(process.env.GROQ_API_KEY);
}

/** Turns a score from 0 to 100 into the label shown on cards. */
export function labelFor(score: number): string {
  if (score >= 75) return "Strong";
  if (score >= 50) return "Good";
  if (score >= 30) return "Partial";
  return "Weak";
}

function clampScore(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, Math.round(n)));
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
    .map((v) => v.trim())
    .slice(0, MAX_LIST_ITEMS);
}

function jobText(job: MatchInput["job"]): string {
  const parts = [
    `Title: ${job.title}`,
    job.requiredSkills.length ? `Required skills: ${job.requiredSkills.join(", ")}` : "",
    job.preferredSkills.length ? `Nice to have: ${job.preferredSkills.join(", ")}` : "",
    job.requirements.length ? `Requirements:\n- ${job.requirements.join("\n- ")}` : "",
    `Description:\n${job.description}`,
  ];
  return parts.filter(Boolean).join("\n\n").slice(0, MAX_JOB_CHARS);
}

const SYSTEM_PROMPT = `You are a fair, careful recruiting assistant. Compare the candidate with the job.
Judge only job-relevant evidence in the CV. Ignore name, gender, age, nationality, religion, photos and any other personal traits.
Reply with JSON only, in this exact shape:
{"overallScore":0-100,"skillsScore":0-100,"experienceScore":0-100,"educationScore":0-100,
"summary":"2-3 plain sentences a recruiter can read in 10 seconds",
"strengths":["up to 5 short points"],"gaps":["up to 5 short points"]}`;

interface GroqResponse {
  choices?: { message?: { content?: string } }[];
  error?: { message?: string };
}

export async function runMatch(input: MatchInput): Promise<MatchResult> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new AiNotConfiguredError();

  const res = await fetch(GROQ_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    body: JSON.stringify({
      model: process.env.GROQ_MODEL || DEFAULT_MODEL,
      temperature: 0.2,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        {
          role: "user",
          content: `JOB\n${jobText(input.job)}\n\nCANDIDATE\n${input.profile.slice(0, MAX_PROFILE_CHARS)}`,
        },
      ],
    }),
  });

  const body = (await res.json().catch(() => ({}))) as GroqResponse;
  if (!res.ok) {
    throw new Error(body.error?.message || `AI service returned ${res.status}`);
  }

  const content = body.choices?.[0]?.message?.content;
  if (!content) throw new Error("AI service returned an empty answer");

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(content) as Record<string, unknown>;
  } catch {
    throw new Error("AI service returned an answer we could not read");
  }

  const overallScore = clampScore(parsed.overallScore);
  return {
    overallScore,
    overallLabel: labelFor(overallScore),
    skillsScore: clampScore(parsed.skillsScore),
    experienceScore: clampScore(parsed.experienceScore),
    educationScore: clampScore(parsed.educationScore),
    summary: typeof parsed.summary === "string" ? parsed.summary.trim() : "",
    strengths: stringList(parsed.strengths),
    gaps: stringList(parsed.gaps),
  };
}
