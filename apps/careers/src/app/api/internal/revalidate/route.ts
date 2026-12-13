import { timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { cacheDelete, CACHE_KEYS } from "@/lib/redis";

/**
 * POST /api/internal/revalidate - The HR app calls this when a job is published,
 * changed or closed, so the careers site shows it straight away instead of after
 * the 5 minute refresh. Protected by INTERNAL_API_SECRET, shared by both apps.
 */
function hasSecret(request: Request): boolean {
  const secret = process.env.INTERNAL_API_SECRET;
  if (!secret) return false;
  const given = Buffer.from(request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "");
  const expected = Buffer.from(secret);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export async function POST(request: Request) {
  if (!hasSecret(request)) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as { jobId?: unknown };
  const jobId = typeof body.jobId === "string" ? body.jobId : null;

  await cacheDelete("career:jobs:*", "career:filters:*", ...(jobId ? [CACHE_KEYS.careerJob(jobId)] : []));
  revalidatePath("/");
  if (jobId) revalidatePath(`/jobs/${jobId}`);

  return NextResponse.json({ success: true });
}
