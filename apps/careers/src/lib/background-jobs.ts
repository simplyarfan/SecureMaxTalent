/**
 * Background Job Queue for Careers App
 *
 * Both careers and web apps share the same database, so we can
 * directly queue jobs that the web app's background worker will process.
 */

import prisma from "@/lib/db";
import { BackgroundJobType, Prisma } from "@prisma/client";

// Job payload types
interface AIMatchScorePayload {
  applicationId: string;
}

type JobPayload = AIMatchScorePayload;

/**
 * Queue a new background job
 * The web app's cron worker will pick this up and process it
 */
async function queueJob<T extends JobPayload>(
  type: BackgroundJobType,
  payload: T,
  options: {
    priority?: number;
    maxAttempts?: number;
    scheduledAt?: Date;
  } = {}
): Promise<string> {
  const job = await prisma.backgroundJob.create({
    data: {
      type,
      payload: payload as unknown as Prisma.InputJsonValue,
      priority: options.priority ?? 0,
      maxAttempts: options.maxAttempts ?? 3,
      scheduledAt: options.scheduledAt,
    },
  });

  return job.id;
}

/**
 * Queue an application for AI match score calculation
 * This inserts into the shared BackgroundJob table that the web app processes
 */
export async function queueAIMatchScore(applicationId: string): Promise<string> {
  console.log(`[AI Match] Queuing application ${applicationId} for scoring`);

  return queueJob<AIMatchScorePayload>(
    "AI_MATCH_SCORE",
    { applicationId },
    { priority: 5 } // Higher priority for user-triggered actions
  );
}

/**
 * Queue a CV for parsing and data extraction
 */
export async function queueCVParsing(
  documentId: string,
  candidateId: string
): Promise<void> {
  console.log(`[CV Parse] Queued document ${documentId} for candidate ${candidateId}`);
  // Future: implement CV_PARSING job type
}
