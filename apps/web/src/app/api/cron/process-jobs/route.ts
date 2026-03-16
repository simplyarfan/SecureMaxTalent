import { NextResponse } from "next/server";
import {
  processJobs,
  getJobStats,
  cleanupOldJobs,
  resetStuckJobs,
} from "@/lib/background-jobs";

// Secret key for cron authentication
const CRON_SECRET = process.env.CRON_SECRET;
const IS_LOCAL_ENV = process.env.NODE_ENV === "development" || process.env.NODE_ENV === "test";

/**
 * POST /api/cron/process-jobs
 * Process pending background jobs
 *
 * This endpoint should be called by a cron job service (e.g., Vercel Cron, GitHub Actions)
 * Set CRON_SECRET environment variable to secure this endpoint
 *
 * Example cron schedule: every 1 minute
 */
export async function POST(request: Request) {
  try {
    if (!CRON_SECRET && !IS_LOCAL_ENV) {
      return NextResponse.json(
        { success: false, error: "CRON_SECRET is required in this environment" },
        { status: 503 }
      );
    }

    if (CRON_SECRET) {
      const authHeader = request.headers.get("authorization");
      if (authHeader !== `Bearer ${CRON_SECRET}`) {
        return NextResponse.json(
          { success: false, error: "Unauthorized" },
          { status: 401 }
        );
      }
    }

    // Parse options from request body
    const body = await request.json().catch(() => ({}));
    const limit = Math.min(body.limit || 10, 50); // Max 50 jobs per run
    const cleanup = body.cleanup ?? false;
    const resetStuck = body.resetStuck ?? true;

    // Reset any stuck jobs first
    let stuckReset = 0;
    if (resetStuck) {
      stuckReset = await resetStuckJobs(30); // Reset jobs stuck for 30+ minutes
    }

    // Process pending jobs
    const result = await processJobs(limit);

    // Optional: Cleanup old jobs
    let cleaned = 0;
    if (cleanup) {
      cleaned = await cleanupOldJobs(7); // Remove jobs older than 7 days
    }

    // Get current stats
    const stats = await getJobStats();

    return NextResponse.json({
      success: true,
      data: {
        processed: result.processed,
        failed: result.failed,
        stuckReset,
        cleaned,
        stats,
      },
    });
  } catch (error) {
    console.error("[Cron] Error processing jobs:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to process jobs",
      },
      { status: 500 }
    );
  }
}

/**
 * GET /api/cron/process-jobs
 * Get job queue stats (for monitoring)
 */
export async function GET(request: Request) {
  try {
    if (!CRON_SECRET && !IS_LOCAL_ENV) {
      return NextResponse.json(
        { success: false, error: "CRON_SECRET is required in this environment" },
        { status: 503 }
      );
    }

    if (CRON_SECRET) {
      const authHeader = request.headers.get("authorization");
      if (authHeader !== `Bearer ${CRON_SECRET}`) {
        return NextResponse.json(
          { success: false, error: "Unauthorized" },
          { status: 401 }
        );
      }
    }

    const stats = await getJobStats();

    return NextResponse.json({
      success: true,
      data: stats,
    });
  } catch (error) {
    console.error("[Cron] Error getting job stats:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to get stats",
      },
      { status: 500 }
    );
  }
}
