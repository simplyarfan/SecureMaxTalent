import { NextResponse } from "next/server";
import { getSession } from "@/lib/portal-auth";
import { downloadFile } from "@/lib/onedrive";
import { readAccountDocuments } from "@/lib/account-documents";

// GET /api/portal/my-profile/documents/[documentId]/file - Open one of your own documents
export async function GET(_request: Request, { params }: { params: Promise<{ documentId: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ success: false, error: "Not authenticated" }, { status: 401 });

  const { documentId } = await params;
  const { documents } = await readAccountDocuments(session.accountId);
  const doc = documents.find((d) => d.id === documentId);
  if (!doc) return NextResponse.json({ success: false, error: "File not found" }, { status: 404 });

  try {
    const buffer = await downloadFile(doc.storagePath);
    const disposition = doc.mimeType === "application/pdf" ? "inline" : "attachment";
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": doc.mimeType,
        "Content-Disposition": `${disposition}; filename*=UTF-8''${encodeURIComponent(doc.name)}`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("[Profile documents] Download failed:", error);
    return NextResponse.json({ success: false, error: "Could not open this file right now" }, { status: 502 });
  }
}
