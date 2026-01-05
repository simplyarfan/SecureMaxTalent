/**
 * Background Job Queue System
 * Lightweight database-backed job queue for serverless environments
 */

import prisma from "@/lib/db";
import { BackgroundJobType, BackgroundJobStatus, Prisma } from "@prisma/client";
import { calculateAndSaveAIMatchScore } from "@/lib/ai-match";

// Job payload types
export interface AIMatchScorePayload {
  applicationId: string;
}

export type JobPayload = AIMatchScorePayload;

// Queue a new job
export async function queueJob<T extends JobPayload>(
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

// Queue AI match score calculation
export async function queueAIMatchScore(applicationId: string): Promise<string> {
  return queueJob<AIMatchScorePayload>(
    "AI_MATCH_SCORE",
    { applicationId },
    { priority: 5 } // Higher priority for user-triggered actions
  );
}

// Process pending jobs
export async function processJobs(
  limit: number = 10,
  types?: BackgroundJobType[]
): Promise<{ processed: number; failed: number }> {
  let processed = 0;
  let failed = 0;

  // Get pending jobs that are ready to run
  const jobs = await prisma.backgroundJob.findMany({
    where: {
      status: "PENDING",
      ...(types && types.length > 0 ? { type: { in: types } } : {}),
      OR: [
        { scheduledAt: null },
        { scheduledAt: { lte: new Date() } },
      ],
    },
    orderBy: [
      { priority: "desc" },
      { createdAt: "asc" },
    ],
    take: limit,
  });

  for (const job of jobs) {
    try {
      // Mark as processing
      await prisma.backgroundJob.update({
        where: { id: job.id },
        data: {
          status: "PROCESSING",
          startedAt: new Date(),
          attempts: job.attempts + 1,
        },
      });

      // Process based on job type
      let result: unknown;
      switch (job.type) {
        case "AI_MATCH_SCORE":
          result = await processAIMatchScore(job.payload as unknown as AIMatchScorePayload);
          break;
        // Add more job types here as needed
        default:
          throw new Error(`Unknown job type: ${job.type}`);
      }

      // Mark as completed
      await prisma.backgroundJob.update({
        where: { id: job.id },
        data: {
          status: "COMPLETED",
          completedAt: new Date(),
          result: result as Prisma.InputJsonValue,
        },
      });

      processed++;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Unknown error";
      const shouldRetry = job.attempts + 1 < job.maxAttempts;

      await prisma.backgroundJob.update({
        where: { id: job.id },
        data: {
          status: shouldRetry ? "PENDING" : "FAILED",
          error: errorMessage,
          // If retrying, schedule for later with exponential backoff
          scheduledAt: shouldRetry
            ? new Date(Date.now() + Math.pow(2, job.attempts) * 1000 * 60) // 1min, 2min, 4min...
            : undefined,
        },
      });

      failed++;
      console.error(`[BackgroundJob] Job ${job.id} failed:`, errorMessage);
    }
  }

  return { processed, failed };
}

// Process AI match score job
async function processAIMatchScore(payload: AIMatchScorePayload): Promise<{ success: boolean }> {
  const result = await calculateAndSaveAIMatchScore(payload.applicationId);
  if (!result.success) {
    throw new Error(result.error || "Failed to calculate AI match score");
  }
  return { success: true };
}

// Get job stats
export async function getJobStats(): Promise<{
  pending: number;
  processing: number;
  completed: number;
  failed: number;
}> {
  const [pending, processing, completed, failed] = await Promise.all([
    prisma.backgroundJob.count({ where: { status: "PENDING" } }),
    prisma.backgroundJob.count({ where: { status: "PROCESSING" } }),
    prisma.backgroundJob.count({ where: { status: "COMPLETED" } }),
    prisma.backgroundJob.count({ where: { status: "FAILED" } }),
  ]);

  return { pending, processing, completed, failed };
}

// Clean up old completed/failed jobs
export async function cleanupOldJobs(olderThanDays: number = 7): Promise<number> {
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - olderThanDays);

  const result = await prisma.backgroundJob.deleteMany({
    where: {
      status: { in: ["COMPLETED", "FAILED", "CANCELLED"] },
      createdAt: { lt: cutoffDate },
    },
  });

  return result.count;
}

// Reset stuck processing jobs (for recovery after crashes)
export async function resetStuckJobs(stuckMinutes: number = 30): Promise<number> {
  const cutoffDate = new Date();
  cutoffDate.setMinutes(cutoffDate.getMinutes() - stuckMinutes);

  const result = await prisma.backgroundJob.updateMany({
    where: {
      status: "PROCESSING",
      startedAt: { lt: cutoffDate },
    },
    data: {
      status: "PENDING",
      error: "Job reset - was stuck in processing state",
    },
  });

  return result.count;
}
