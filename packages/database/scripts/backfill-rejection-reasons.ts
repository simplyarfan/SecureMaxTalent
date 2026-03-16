/**
 * Migration Script: Backfill Rejection Reasons
 *
 * This script finds all rejected applications that don't have a rejectedReason
 * and assigns a random reason from the predefined list.
 *
 * Run with: npx ts-node scripts/backfill-rejection-reasons.ts
 */

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

// Same list as used in the RejectConfirmationModal
const REJECTION_REASONS = [
  "Not enough experience for the role",
  "Skills don't match the requirements",
  "Cultural fit concerns",
  "Salary expectations too high",
  "Failed technical assessment",
  "Better qualified candidates available",
  "Position filled by another candidate",
  "Unresponsive during the process",
  "Other",
];

function getRandomReason(): string {
  const index = Math.floor(Math.random() * REJECTION_REASONS.length);
  return REJECTION_REASONS[index];
}

async function backfillRejectionReasons() {
  console.log("Starting migration: Backfill rejection reasons...\n");

  // Find all rejected applications without a rejection reason
  const rejectedApplications = await prisma.application.findMany({
    where: {
      status: "REJECTED",
      rejectedReason: null,
    },
    select: {
      id: true,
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
  });

  console.log(
    `Found ${rejectedApplications.length} rejected application(s) without a reason.\n`
  );

  let updatedCount = 0;
  let errorCount = 0;

  for (const app of rejectedApplications) {
    try {
      const reason = getRandomReason();
      const applicantName =
        app.candidate?.fullName || app.guestApplicant?.fullName || "Unknown";

      await prisma.application.update({
        where: { id: app.id },
        data: { rejectedReason: reason },
      });

      console.log(
        `✓ Updated: ${applicantName} (${app.job.title}) → "${reason}"`
      );
      updatedCount++;
    } catch (error) {
      console.error(`✗ Error updating application ${app.id}:`, error);
      errorCount++;
    }
  }

  console.log("\n" + "=".repeat(50));
  console.log("Migration complete!");
  console.log(`  Applications updated: ${updatedCount}`);
  console.log(`  Errors: ${errorCount}`);
  console.log("=".repeat(50));
}

// Run the migration
backfillRejectionReasons()
  .catch((error) => {
    console.error("Migration failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
