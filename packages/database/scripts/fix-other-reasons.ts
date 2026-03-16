/**
 * Fix Script: Update "Other" rejection reasons from backfill
 *
 * This script finds all rejected applications that have "Other" as the reason
 * and assigns a more meaningful reason.
 *
 * Run with: npx ts-node scripts/fix-other-reasons.ts
 */

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

// Reasons to randomly assign (excluding "Other")
const REPLACEMENT_REASONS = [
  "Not enough experience for the role",
  "Skills don't match the requirements",
  "Cultural fit concerns",
  "Better qualified candidates available",
  "Position filled by another candidate",
];

function getRandomReason(): string {
  const index = Math.floor(Math.random() * REPLACEMENT_REASONS.length);
  return REPLACEMENT_REASONS[index];
}

async function fixOtherReasons() {
  console.log("Starting fix: Update 'Other' rejection reasons...\n");

  // Find all rejected applications with "Other" as the reason
  const applicationsWithOther = await prisma.application.findMany({
    where: {
      status: "REJECTED",
      rejectedReason: "Other",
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
    `Found ${applicationsWithOther.length} application(s) with "Other" as the reason.\n`
  );

  let updatedCount = 0;
  let errorCount = 0;

  for (const app of applicationsWithOther) {
    try {
      const newReason = getRandomReason();
      const applicantName =
        app.candidate?.fullName || app.guestApplicant?.fullName || "Unknown";

      await prisma.application.update({
        where: { id: app.id },
        data: { rejectedReason: newReason },
      });

      console.log(
        `✓ Updated: ${applicantName} (${app.job.title}) → "${newReason}"`
      );
      updatedCount++;
    } catch (error) {
      console.error(`✗ Error updating application ${app.id}:`, error);
      errorCount++;
    }
  }

  console.log("\n" + "=".repeat(50));
  console.log("Fix complete!");
  console.log(`  Applications updated: ${updatedCount}`);
  console.log(`  Errors: ${errorCount}`);
  console.log("=".repeat(50));
}

// Run the fix
fixOtherReasons()
  .catch((error) => {
    console.error("Fix failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
