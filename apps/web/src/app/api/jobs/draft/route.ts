import { NextResponse } from "next/server";
import mammoth from "mammoth";
import { extractText } from "unpdf";
import { getCurrentUser } from "@/lib/auth";
import { AiNotConfiguredError, isAiConfigured } from "@/lib/ai-match";
import { draftJob, MIN_JD_CHARS } from "@/lib/ai-job-draft";
import { limitAiRequests } from "@/lib/rate-limit";

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
const DOCX_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

function fail(error: string, status: number) {
  return NextResponse.json({ success: false, error }, { status });
}

/** Plain text from an uploaded JD: PDF, Word or plain text. */
async function fileText(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  const buffer = Buffer.from(await file.arrayBuffer());
  if (file.type === "application/pdf" || name.endsWith(".pdf")) {
    const { text } = await extractText(new Uint8Array(buffer), { mergePages: true });
    return text;
  }
  if (file.type === DOCX_TYPE || name.endsWith(".docx")) {
    const { value } = await mammoth.extractRawText({ buffer });
    return value;
  }
  if (file.type.startsWith("text/") || name.endsWith(".txt") || name.endsWith(".md")) {
    return buffer.toString("utf8");
  }
  throw new Error("UNSUPPORTED");
}

/**
 * POST /api/jobs/draft
 * Takes a rough JD (pasted text and/or a PDF, .docx or .txt file) and returns a full job draft
 * for the job form. Nothing is saved: the person reviews it in the form first.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return fail("Unauthorized", 401);
  if (!isAiConfigured()) return fail(new AiNotConfiguredError().message, 503);
  const limited = await limitAiRequests(user.id);
  if (limited) return limited;

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail("Send the JD as text or a file", 400);
  }

  const parts: string[] = [];
  const pasted = form.get("text");
  if (typeof pasted === "string" && pasted.trim()) parts.push(pasted.trim());

  const file = form.get("file");
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_FILE_BYTES) return fail("That file is over 5 MB", 400);
    try {
      const extracted = (await fileText(file)).trim();
      if (extracted) parts.push(extracted);
    } catch (err) {
      if (err instanceof Error && err.message === "UNSUPPORTED") {
        return fail("Upload a PDF, Word (.docx) or text file, or paste the JD", 400);
      }
      console.error("Couldn't read JD file:", err);
      return fail("Couldn't read that file. Try pasting the text instead.", 400);
    }
  }

  const jd = parts.join("\n\n");
  if (jd.length < MIN_JD_CHARS) return fail("Write a line or two about the role first", 400);

  try {
    const draft = await draftJob(jd);
    return NextResponse.json({ success: true, data: draft });
  } catch (err) {
    console.error("Job draft failed:", err);
    return fail("The AI couldn't draft this job right now. Try again in a moment.", 502);
  }
}
