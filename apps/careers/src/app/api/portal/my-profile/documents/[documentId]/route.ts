import { NextResponse } from "next/server";
import { getSession } from "@/lib/portal-auth";
import { deleteFile } from "@/lib/onedrive";
import { readAccountDocuments, writeAccountDocuments } from "@/lib/account-documents";

// DELETE /api/portal/my-profile/documents/[documentId] - Remove one of the candidate's documents
export async function DELETE(_request: Request, { params }: { params: Promise<{ documentId: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ success: false, error: "Not authenticated" }, { status: 401 });

  const { documentId } = await params;
  const { info, documents } = await readAccountDocuments(session.accountId);
  const doc = documents.find((d) => d.id === documentId);
  if (!doc) return NextResponse.json({ success: false, error: "File not found" }, { status: 404 });

  await writeAccountDocuments(session.accountId, info, documents.filter((d) => d.id !== documentId));
  deleteFile(doc.storagePath).catch((error) => console.error("[Profile documents] Could not delete the file:", error));
  return NextResponse.json({ success: true });
}
