import { NextResponse } from "next/server";
import { getSession } from "@/lib/portal-auth";
import { uploadCandidateFile } from "@/lib/onedrive";
import { CV_STORAGE_ERROR, readCvUpload } from "@/lib/application-cv";
import {
  MAX_PROFILE_FILES,
  newDocumentId,
  readAccountDocuments,
  toPublicDocument,
  writeAccountDocuments,
} from "@/lib/account-documents";

// GET /api/portal/my-profile/documents - The candidate's extra documents
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ success: false, error: "Not authenticated" }, { status: 401 });

  const { documents, hasCv } = await readAccountDocuments(session.accountId);
  return NextResponse.json({
    success: true,
    data: { documents: documents.map(toPublicDocument), hasCv, maxFiles: MAX_PROFILE_FILES },
  });
}

// POST /api/portal/my-profile/documents - Add a document (PDF or Word, up to 10 MB)
export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!session) return NextResponse.json({ success: false, error: "Not authenticated" }, { status: 401 });

    const { info, documents, hasCv } = await readAccountDocuments(session.accountId);
    if (documents.length + (hasCv ? 1 : 0) >= MAX_PROFILE_FILES) {
      return NextResponse.json(
        { success: false, error: `You can keep up to ${MAX_PROFILE_FILES} files. Remove one to add another.` },
        { status: 400 }
      );
    }

    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ success: false, error: "Please choose a file" }, { status: 400 });
    }
    const upload = await readCvUpload(file);
    if ("error" in upload) {
      // The CV checks speak about a CV; say "file" here
      return NextResponse.json({ success: false, error: upload.error.replace(/\bCV\b/g, "file") }, { status: 400 });
    }

    const id = newDocumentId();
    let storagePath: string;
    try {
      const stored = await uploadCandidateFile(upload.buffer, upload.fileName, session.accountId, `doc-${id}`, upload.mimeType);
      storagePath = stored.fileId;
    } catch (error) {
      console.error("[Profile documents] Upload failed:", error instanceof Error ? error.message : error);
      return NextResponse.json({ success: false, error: CV_STORAGE_ERROR }, { status: 503 });
    }

    const doc = {
      id,
      name: upload.fileName,
      storagePath,
      mimeType: upload.mimeType,
      size: upload.buffer.length,
      uploadedAt: new Date().toISOString(),
    };
    await writeAccountDocuments(session.accountId, info, [...documents, doc]);
    return NextResponse.json({ success: true, data: toPublicDocument(doc) });
  } catch (error) {
    console.error("[Profile documents] Unexpected error:", error);
    return NextResponse.json({ success: false, error: "Failed to save the file" }, { status: 500 });
  }
}
