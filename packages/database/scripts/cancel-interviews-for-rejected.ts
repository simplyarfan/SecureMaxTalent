/**
 * Migration Script: Cancel Interviews for Rejected/Withdrawn Applications
 *
 * This script finds all applications that are REJECTED or WITHDRAWN
 * and cancels any scheduled interviews associated with them.
 *
 * Run with: npx ts-node scripts/cancel-interviews-for-rejected.ts
 */

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function cancelInterviewsForRejectedApplications() {
  console.log("Starting migration: Cancel interviews for rejected/withdrawn applications...\n");

  // Find all scheduled interviews for rejected or withdrawn applications
  const scheduledInterviews = await prisma.interview.findMany({
    where: {
      status: "SCHEDULED",
      application: {
        status: {
          in: ["REJECTED", "WITHDRAWN"],
        },
      },
    },
    include: {
      application: {
        select: {
          id: true,
          status: true,
          candidate: {
            select: { fullName: true },
          },
          guestApplicant: {
            select: { fullName: true },
          },
          job: {
            select: { title: true },
          },
        },
      },
    },
  });

  console.log(
    `Found ${scheduledInterviews.length} scheduled interview(s) for rejected/withdrawn applications.\n`
  );

  if (scheduledInterviews.length === 0) {
    console.log("No interviews to cancel.");
    return;
  }

  let cancelledCount = 0;
  let errorCount = 0;

  for (const interview of scheduledInterviews) {
    try {
      const applicantName =
        interview.application.candidate?.fullName ||
        interview.application.guestApplicant?.fullName ||
        "Unknown";

      await prisma.interview.update({
        where: { id: interview.id },
        data: { status: "CANCELLED" },
      });

      // Create activity record
      await prisma.activity.create({
        data: {
          entityType: "interview",
          entityId: interview.id,
          action: "interview_cancelled",
          applicationId: interview.application.id,
          metadata: {
            candidateName: applicantName,
            jobTitle: interview.application.job.title,
            reason: `Application ${interview.application.status.toLowerCase()} - interview auto-cancelled (backfill)`,
            autoCancelled: true,
            backfill: true,
          },
        },
      });

      console.log(
        `✓ Cancelled: ${applicantName} - ${interview.application.job.title} (${interview.application.status})`
      );
      cancelledCount++;
    } catch (error) {
      console.error(`✗ Error cancelling interview ${interview.id}:`, error);
      errorCount++;
    }
  }

  console.log("\n" + "=".repeat(50));
  console.log("Migration complete!");
  console.log(`  Interviews cancelled: ${cancelledCount}`);
  console.log(`  Errors: ${errorCount}`);
  console.log("=".repeat(50));
}

// Run the migration
cancelInterviewsForRejectedApplications()
  .catch((error) => {
    console.error("Migration failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
