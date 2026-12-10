import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { hasBearerSecret, secretsMatch } from "@/lib/bearer-secret";

// Secret key for cron authentication
const CRON_SECRET = process.env.CRON_SECRET;
const IS_LOCAL_ENV = process.env.NODE_ENV === "development" || process.env.NODE_ENV === "test";

/**
 * GET /api/cron/keep-alive
 *
 * Lightweight database ping to prevent Neon serverless from suspending.
 * Neon Free tier suspends after 5 minutes of inactivity, causing cold starts.
 *
 * Call this endpoint every 4 minutes from:
 * - Vercel Cron (vercel.json)
 * - External cron service (cron-job.org, easycron.com)
 * - GitHub Actions scheduled workflow
 *
 * Example cron expression: every 4 minutes
 */
export async function GET(request: Request) {
  const startTime = Date.now();

  try {
    if (!CRON_SECRET && !IS_LOCAL_ENV) {
      return NextResponse.json(
        { success: false, error: "CRON_SECRET is required in this environment" },
        { status: 503 }
      );
    }

    if (CRON_SECRET) {
      const querySecret = new URL(request.url).searchParams.get("secret") ?? "";

      // Accept the secret from the header, or the query string for cron services that can't set headers
      if (!hasBearerSecret(request, CRON_SECRET) && !secretsMatch(querySecret, CRON_SECRET)) {
        return NextResponse.json(
          { success: false, error: "Unauthorized" },
          { status: 401 }
        );
      }
    }

    // Simple query to keep database connection alive
    // This is the lightest possible query - just returns 1
    const result = await prisma.$queryRaw<[{ ping: number }]>`SELECT 1 as ping`;

    const responseTime = Date.now() - startTime;
    const isWarm = responseTime < 500; // Cold start typically takes 3-5 seconds

    return NextResponse.json({
      success: true,
      data: {
        status: "alive",
        ping: result[0]?.ping === 1 ? "ok" : "error",
        responseTime: `${responseTime}ms`,
        databaseState: isWarm ? "warm" : "cold_start",
        timestamp: new Date().toISOString(),
      },
    });
  } catch (error) {
    const responseTime = Date.now() - startTime;
    console.error("[Keep-Alive] Database ping failed:", error);

    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Database ping failed",
        responseTime: `${responseTime}ms`,
        timestamp: new Date().toISOString(),
      },
      { status: 500 }
    );
  }
}
