/**
 * Migration Script: Link Orphaned Guest Applications
 *
 * This script finds all GuestApplicant records whose email matches:
 * 1. An existing Candidate record (for the same company), OR
 * 2. A registered CandidateAccount (creates Candidate record if needed)
 *
 * And links their applications to that Candidate.
 *
 * Run with: npx ts-node scripts/link-orphaned-guest-applications.ts
 */

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function linkOrphanedGuestApplications() {
  console.log("Starting migration: Link orphaned guest applications...\n");

  // Find all guest applicants that still have applications
  const guestApplicants = await prisma.guestApplicant.findMany({
    where: {
      application: {
        isNot: null,
      },
    },
    include: {
      application: {
        select: { id: true, profileSnapshot: true },
      },
    },
  });

  console.log(`Found ${guestApplicants.length} guest applicant(s) to check.\n`);

  let linkedCount = 0;
  let createdCount = 0;
  let skippedCount = 0;
  let errorCount = 0;

  // Group guest applicants by email to process together
  const guestsByEmail = new Map<string, typeof guestApplicants>();
  for (const guest of guestApplicants) {
    const email = guest.email.toLowerCase();
    if (!guestsByEmail.has(email)) {
      guestsByEmail.set(email, []);
    }
    guestsByEmail.get(email)!.push(guest);
  }

  for (const [email, guests] of guestsByEmail) {
    try {
      // Check if there's a registered CandidateAccount for this email
      const account = await prisma.candidateAccount.findUnique({
        where: { email },
      });

      if (!account) {
        // No registered account, skip all guests with this email
        console.log(`Skipped: ${email} (no registered account)`);
        skippedCount += guests.length;
        continue;
      }

      // Group by company
      const guestsByCompany = new Map<string, typeof guests>();
      for (const guest of guests) {
        if (!guestsByCompany.has(guest.companyId)) {
          guestsByCompany.set(guest.companyId, []);
        }
        guestsByCompany.get(guest.companyId)!.push(guest);
      }

      for (const [companyId, companyGuests] of guestsByCompany) {
        // Find or create Candidate for this company
        let candidate = await prisma.candidate.findFirst({
          where: { email, companyId },
        });

        if (!candidate) {
          // Create a new Candidate linked to the account
          const firstGuest = companyGuests[0];
          candidate = await prisma.candidate.create({
            data: {
              email,
              fullName: account.fullName,
              phone: firstGuest.phone || account.phone || null,
              location: firstGuest.location || null,
              linkedinUrl: firstGuest.linkedinUrl || null,
              portfolioUrl: firstGuest.portfolioUrl || null,
              skills: (firstGuest.parsedData as { skills?: string[] } | null)?.skills || [],
              companyId,
              accountId: account.id,
              source: "Direct",
            },
          });
          createdCount++;
          console.log(`Created Candidate: ${account.fullName} (${email}) for company ${companyId}`);
        } else if (!candidate.accountId) {
          // Link existing candidate to account
          await prisma.candidate.update({
            where: { id: candidate.id },
            data: {
              accountId: account.id,
              fullName: account.fullName,
            },
          });
          console.log(`Linked existing Candidate to account: ${candidate.fullName} → ${account.fullName}`);
        }

        // Link all applications from these guest applicants to the candidate
        for (const guest of companyGuests) {
          if (guest.application) {
            console.log(`Linking: ${guest.email} (Guest: ${guest.fullName}) → Candidate: ${candidate.fullName}`);

            const snapshot = guest.application.profileSnapshot as Record<string, unknown> | null;

            if (snapshot) {
              await prisma.application.update({
                where: { id: guest.application.id },
                data: {
                  candidateId: candidate.id,
                  guestApplicantId: null,
                  profileSnapshot: {
                    ...snapshot,
                    fullName: account.fullName, // Use the registered name
                  },
                },
              });
            } else {
              await prisma.application.update({
                where: { id: guest.application.id },
                data: {
                  candidateId: candidate.id,
                  guestApplicantId: null,
                },
              });
            }

            console.log(`  ✓ Application ${guest.application.id} linked to candidate ${candidate.id}`);
            linkedCount++;
          }
        }
      }
    } catch (error) {
      console.error(`  ✗ Error processing email ${email}:`, error);
      errorCount += guests.length;
    }
  }

  console.log("\n" + "=".repeat(50));
  console.log("Migration complete!");
  console.log(`  Candidates created: ${createdCount}`);
  console.log(`  Applications linked: ${linkedCount}`);
  console.log(`  Skipped (no registered account): ${skippedCount}`);
  console.log(`  Errors: ${errorCount}`);
  console.log("=".repeat(50));
}

// Run the migration
linkOrphanedGuestApplications()
  .catch((error) => {
    console.error("Migration failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
