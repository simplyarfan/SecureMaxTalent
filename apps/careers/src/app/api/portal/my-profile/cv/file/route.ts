import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getSession } from "@/lib/portal-auth";
import { downloadFile } from "@/lib/onedrive";

const MIME_BY_EXTENSION: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

/**
 * GET /api/portal/my-profile/cv/file - Open the signed-in candidate's own saved CV.
 * PDFs open in the browser; Word files download.
 */
export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ success: false, error: "Not authenticated" }, { status: 401 });
  }

  const account = await prisma.candidateAccount.findUnique({
    where: { id: session.accountId },
    select: { resumeStoragePath: true, resumeFileName: true },
  });
  if (!account?.resumeStoragePath) {
    return NextResponse.json({ success: false, error: "No CV saved" }, { status: 404 });
  }

  try {
    const buffer = await downloadFile(account.resumeStoragePath);
    const fileName = account.resumeFileName || "CV.pdf";
    const ext = fileName.split(".").pop()?.toLowerCase() || "";
    const mimeType = MIME_BY_EXTENSION[ext] || "application/octet-stream";
    const disposition = mimeType === "application/pdf" ? "inline" : "attachment";

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": mimeType,
        "Content-Disposition": `${disposition}; filename*=UTF-8''${encodeURIComponent(fileName)}`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("[Profile CV] Download failed:", error);
    return NextResponse.json({ success: false, error: "Could not open your CV right now" }, { status: 502 });
  }
}
