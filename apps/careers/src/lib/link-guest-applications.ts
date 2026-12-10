/**
 * When someone signs up with an email they already applied with as a guest, attach those
 * applications to their new account so they show up in the portal.
 */

import prisma from "@/lib/db";
import { ApplicationSource } from "@prisma/client";

const SELF_APPLIED_SOURCES: ApplicationSource[] = [ApplicationSource.DIRECT, ApplicationSource.GUEST];

export interface LinkableAccount {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
}

export async function linkGuestApplications(
  account: LinkableAccount,
): Promise<void> {
  try {
    // Guest applications today create a company Candidate record with no account.
    // Claim those that came from an application they made themselves.
    await prisma.candidate.updateMany({
      where: {
        email: { equals: account.email, mode: "insensitive" },
        accountId: null,
        applications: { some: { source: { in: SELF_APPLIED_SOURCES } } },
      },
      data: { accountId: account.id },
    });

    // Older guest applications kept their own GuestApplicant record
    // Find all guest applicants with this email
    const guestApplicants = await prisma.guestApplicant.findMany({
      where: { email: { equals: account.email, mode: "insensitive" } },
      include: {
        application: {
          select: { id: true, jobId: true },
        },
      },
    });

    if (guestApplicants.length > 0) {
      // Get unique company IDs from guest applications
      const companyIds = [...new Set(guestApplicants.map((g) => g.companyId))];

      for (const companyId of companyIds) {
        // Find or create a Candidate profile for this company
        let candidate = await prisma.candidate.findFirst({
          where: {
            email: account.email,
            companyId,
          },
        });

        if (!candidate) {
          // Get the first guest applicant for this company to use their data
          const guestForCompany = guestApplicants.find(
            (g) => g.companyId === companyId,
          );

          candidate = await prisma.candidate.create({
            data: {
              email: account.email,
              fullName: account.fullName,
              phone: guestForCompany?.phone || account.phone || null,
              location: guestForCompany?.location || null,
              linkedinUrl: guestForCompany?.linkedinUrl || null,
              portfolioUrl: guestForCompany?.portfolioUrl || null,
              skills:
                (guestForCompany?.parsedData as { skills?: string[] } | null)
                  ?.skills || [],
              companyId,
              accountId: account.id,
              source: "DIRECT",
            },
          });
        } else {
          // Link existing candidate to this account and update name to registration name
          await prisma.candidate.update({
            where: { id: candidate.id },
            data: {
              accountId: account.id,
              fullName: account.fullName, // Trust user's self-provided name
              phone: account.phone || candidate.phone, // Update phone if provided
            },
          });
        }

        // Link all applications from guest applicants to this candidate
        const guestIdsForCompany = guestApplicants
          .filter((g) => g.companyId === companyId)
          .map((g) => g.id);

        await prisma.application.updateMany({
          where: {
            guestApplicantId: { in: guestIdsForCompany },
          },
          data: {
            candidateId: candidate.id,
            guestApplicantId: null,
          },
        });

        // Update profileSnapshot.fullName for ALL applications of this candidate
        // This is the ONLY field that can ever be changed in snapshots
        const allApplications = await prisma.application.findMany({
          where: { candidateId: candidate.id },
          select: { id: true, profileSnapshot: true },
        });

        for (const app of allApplications) {
          if (app.profileSnapshot && typeof app.profileSnapshot === "object") {
            const snapshot = app.profileSnapshot as Record<string, unknown>;
            await prisma.application.update({
              where: { id: app.id },
              data: {
                profileSnapshot: {
                  ...snapshot,
                  fullName: account.fullName, // Update to registration name
                },
              },
            });
          }
        }
      }
    }
  } catch (linkError) {
    // Never block sign-up on this; the applications can still be linked later
    console.error("[Sign up] Failed to link guest applications:", linkError);
  }
}
