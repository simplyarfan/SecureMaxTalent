import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/db";
import { getSession } from "@/lib/portal-auth";
import { deleteFile, uploadCandidateFile } from "@/lib/onedrive";
import { CV_STORAGE_ERROR, readCvUpload } from "@/lib/application-cv";
import { MAX_PROFILE_FILES, readAccountDocuments } from "@/lib/account-documents";

/** Where the candidate opens their own saved CV. It never expires. */
const OWN_CV_PATH = "/api/portal/my-profile/cv/file";

/**
 * POST /api/portal/my-profile/cv - Save or replace the CV on the candidate's profile.
 *
 * The file is stored as uploaded; nothing is read from it. Applications keep
 * their own copy of the CV they were sent with, so replacing or removing the
 * profile CV never changes an application the hiring team already has.
 */
export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ success: false, error: "Not authenticated" }, { status: 401 });
    }

    const formData = await request.formData();
    const file = formData.get("cv") ?? formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ success: false, error: "Please choose a CV file" }, { status: 400 });
    }

    const upload = await readCvUpload(file);
    if ("error" in upload) {
      return NextResponse.json({ success: false, error: upload.error }, { status: 400 });
    }

    const account = await prisma.candidateAccount.findUnique({
      where: { id: session.accountId },
      select: { resumeStoragePath: true },
    });

    // A first CV takes one of the profile's file slots
    if (!account?.resumeStoragePath) {
      const { documents } = await readAccountDocuments(session.accountId);
      if (documents.length >= MAX_PROFILE_FILES) {
        return NextResponse.json(
          { success: false, error: `You can keep up to ${MAX_PROFILE_FILES} files. Remove one to add your CV.` },
          { status: 400 }
        );
      }
    }

    let storagePath: string;
    try {
      const result = await uploadCandidateFile(upload.buffer, upload.fileName, session.accountId, "cv", upload.mimeType);
      storagePath = result.fileId;
    } catch (error) {
      console.error("[Profile CV] Upload failed:", error instanceof Error ? error.message : error);
      return NextResponse.json({ success: false, error: CV_STORAGE_ERROR }, { status: 503 });
    }

    const updated = await prisma.candidateAccount.update({
      where: { id: session.accountId },
      data: {
        resumeUrl: OWN_CV_PATH,
        resumeFileName: upload.fileName,
        resumeStoragePath: storagePath,
        parsedData: Prisma.DbNull,
      },
      select: { resumeUrl: true, resumeFileName: true },
    });

    // Remove the previous file only after the new one is saved.
    if (account?.resumeStoragePath && account.resumeStoragePath !== storagePath) {
      deleteFile(account.resumeStoragePath).catch((error) =>
        console.error("[Profile CV] Could not delete the previous file:", error)
      );
    }

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    console.error("[Profile CV] Unexpected error:", error);
    return NextResponse.json({ success: false, error: "Failed to save CV" }, { status: 500 });
  }
}

// DELETE /api/portal/my-profile/cv - Remove the CV from the profile
export async function DELETE() {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ success: false, error: "Not authenticated" }, { status: 401 });
    }

    const account = await prisma.candidateAccount.findUnique({
      where: { id: session.accountId },
      select: { resumeStoragePath: true },
    });

    await prisma.candidateAccount.update({
      where: { id: session.accountId },
      data: { resumeUrl: null, resumeFileName: null, resumeStoragePath: null, parsedData: Prisma.DbNull },
    });

    if (account?.resumeStoragePath) {
      deleteFile(account.resumeStoragePath).catch((error) =>
        console.error("[Profile CV] Could not delete the file:", error)
      );
    }

    return NextResponse.json({ success: true, message: "CV removed from profile" });
  } catch (error) {
    console.error("[Profile CV] Remove failed:", error);
    return NextResponse.json({ success: false, error: "Failed to remove CV" }, { status: 500 });
  }
}
