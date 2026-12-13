/**
 * When someone who applied as a guest makes an account, carry over what they
 * already gave us, so they don't retype their name or upload their CV again.
 */
import prisma from "@/lib/db";
import { downloadFile, uploadCandidateFile } from "@/lib/onedrive";

/** Where the candidate opens their own saved CV (same as the profile CV route) */
const OWN_CV_PATH = "/api/portal/my-profile/cv/file";

/** The name from their latest guest application, to fill in the sign-up name step */
export async function guestNameForEmail(email: string): Promise<string | null> {
  const candidate = await prisma.candidate.findFirst({
    where: { email: { equals: email, mode: "insensitive" }, accountId: null },
    orderBy: { createdAt: "desc" },
    select: { fullName: true },
  });
  if (candidate?.fullName) return candidate.fullName;
  const guest = await prisma.guestApplicant.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
    orderBy: { createdAt: "desc" },
    select: { fullName: true },
  });
  return guest?.fullName ?? null;
}

/**
 * Fill the empty parts of an account's profile from their latest application
 * made before they had an account: phone, location, links, title and skills.
 * Only empty fields are filled, so nothing they typed on their profile is lost.
 * Run it after linkGuestApplications, which attaches those applications.
 */
export async function carryOverGuestDetails(accountId: string): Promise<void> {
  try {
    const [account, latest] = await Promise.all([
      prisma.candidateAccount.findUnique({
        where: { id: accountId },
        select: {
          phone: true,
          location: true,
          linkedinUrl: true,
          portfolioUrl: true,
          currentTitle: true,
          currentCompany: true,
          experienceYears: true,
          skills: true,
          summary: true,
        },
      }),
      prisma.candidate.findFirst({
        where: { accountId },
        orderBy: { updatedAt: "desc" },
        select: {
          phone: true,
          location: true,
          linkedinUrl: true,
          portfolioUrl: true,
          currentTitle: true,
          currentCompany: true,
          experienceYears: true,
          skills: true,
          summary: true,
        },
      }),
    ]);
    if (!account || !latest) return;

    const data = {
      ...(!account.phone && latest.phone ? { phone: latest.phone } : {}),
      ...(!account.location && latest.location ? { location: latest.location } : {}),
      ...(!account.linkedinUrl && latest.linkedinUrl ? { linkedinUrl: latest.linkedinUrl } : {}),
      ...(!account.portfolioUrl && latest.portfolioUrl ? { portfolioUrl: latest.portfolioUrl } : {}),
      ...(!account.currentTitle && latest.currentTitle ? { currentTitle: latest.currentTitle } : {}),
      ...(!account.currentCompany && latest.currentCompany ? { currentCompany: latest.currentCompany } : {}),
      ...(account.experienceYears === null && latest.experienceYears !== null ? { experienceYears: latest.experienceYears } : {}),
      ...(account.skills.length === 0 && latest.skills.length > 0 ? { skills: latest.skills } : {}),
      ...(!account.summary && latest.summary ? { summary: latest.summary } : {}),
    };
    if (Object.keys(data).length === 0) return;
    await prisma.candidateAccount.update({ where: { id: accountId }, data });
  } catch (error) {
    console.error("Couldn't carry over guest details:", error instanceof Error ? error.message : error);
  }
}

/**
 * Copy the CV from their latest application onto a new account's profile.
 * The file is copied, not shared, so the application keeps its own CV if they
 * later replace or remove the one on their profile. Best effort.
 */
export async function carryOverGuestCv(accountId: string): Promise<void> {
  try {
    const account = await prisma.candidateAccount.findUnique({
      where: { id: accountId },
      select: { resumeStoragePath: true },
    });
    if (!account || account.resumeStoragePath) return;

    const cv = await prisma.document.findFirst({
      where: { documentType: "CV", application: { candidate: { accountId } } },
      orderBy: { createdAt: "desc" },
      select: { oneDriveId: true, fileName: true, mimeType: true },
    });
    if (!cv) return;

    const buffer = await downloadFile(cv.oneDriveId);
    const upload = await uploadCandidateFile(buffer, cv.fileName, accountId, "cv", cv.mimeType ?? "application/pdf");
    await prisma.candidateAccount.update({
      where: { id: accountId },
      data: { resumeUrl: OWN_CV_PATH, resumeFileName: cv.fileName, resumeStoragePath: upload.fileId },
    });
  } catch (error) {
    console.error("Couldn't carry over the guest CV:", error instanceof Error ? error.message : error);
  }
}
