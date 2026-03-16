import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import prisma from "@/lib/db";
import { getDownloadUrl, getFileInfo, downloadFile, deleteFile } from "@/lib/onedrive";
import mammoth from "mammoth";

// Helper to check if file is a DOCX
function isDocxFile(fileName: string, mimeType: string | null): boolean {
  const fileNameLower = fileName.toLowerCase();
  return (
    fileNameLower.endsWith(".docx") ||
    mimeType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  );
}

// Convert DOCX buffer to styled HTML
async function convertDocxToHtml(buffer: Buffer): Promise<string> {
  const result = await mammoth.convertToHtml({ buffer });

  // Wrap in styled HTML document for nice viewing
  const styledHtml = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <style>
    * {
      box-sizing: border-box;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      line-height: 1.6;
      color: #1f2937;
      max-width: 800px;
      margin: 0 auto;
      padding: 40px 24px;
      background: #ffffff;
    }
    h1, h2, h3, h4, h5, h6 {
      color: #111827;
      margin-top: 1.5em;
      margin-bottom: 0.5em;
      font-weight: 600;
    }
    h1 { font-size: 1.875rem; }
    h2 { font-size: 1.5rem; }
    h3 { font-size: 1.25rem; }
    p {
      margin: 0 0 1em 0;
    }
    ul, ol {
      margin: 0 0 1em 0;
      padding-left: 2em;
    }
    li {
      margin-bottom: 0.25em;
    }
    table {
      border-collapse: collapse;
      width: 100%;
      margin: 1em 0;
    }
    th, td {
      border: 1px solid #d1d5db;
      padding: 8px 12px;
      text-align: left;
    }
    th {
      background: #f3f4f6;
      font-weight: 600;
    }
    a {
      color: #2563eb;
      text-decoration: none;
    }
    a:hover {
      text-decoration: underline;
    }
    img {
      max-width: 100%;
      height: auto;
    }
    strong, b {
      font-weight: 600;
    }
    em, i {
      font-style: italic;
    }
  </style>
</head>
<body>
  ${result.value}
</body>
</html>`;

  return styledHtml;
}

// CORS headers for cross-origin requests
// Also includes security headers - X-Frame-Options set to SAMEORIGIN to allow iframe embedding
// Note: We set this here directly because next.config.js headers are cumulative and
// the general /:path* rule would also apply, causing DENY to override SAMEORIGIN
const corsHeaders = {
  "Access-Control-Allow-Origin": process.env.NEXT_PUBLIC_CAREERS_URL || "http://localhost:3000",
  "Access-Control-Allow-Methods": "GET, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Allow-Credentials": "true",
  "X-Frame-Options": "SAMEORIGIN",
  "X-Content-Type-Options": "nosniff",
  "X-XSS-Protection": "1; mode=block",
};

// Handle OPTIONS preflight request
export async function OPTIONS() {
  return new NextResponse(null, { status: 200, headers: corsHeaders });
}

/**
 * GET /api/files/[id]
 *
 * Get file info and fresh download URL
 * Supports both Document records and ApplicationAttachment records
 * Query params:
 * - download=true: Redirect to download URL
 * - view=true: Proxy the file content for viewing in browser
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    // Require authentication for all file access
    const user = await getCurrentUser();
    if (!user?.id) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401, headers: corsHeaders }
      );
    }

    const { id } = await params;
    const { searchParams } = new URL(request.url);
    const shouldDownload = searchParams.get("download") === "true";
    const shouldView = searchParams.get("view") === "true";

    // Look up document in database
    // First try by document ID, then by OneDrive ID
    let document = await prisma.document.findUnique({
      where: { id },
      include: {
        candidate: {
          select: { id: true, companyId: true },
        },
        application: {
          select: { id: true, jobId: true },
        },
      },
    });

    if (!document) {
      // Try finding by OneDrive ID
      document = await prisma.document.findUnique({
        where: { oneDriveId: id },
        include: {
          candidate: {
            select: { id: true, companyId: true },
          },
          application: {
            select: { id: true, jobId: true },
          },
        },
      });
    }

    // If not found as Document, try ApplicationAttachment
    // ApplicationAttachment stores OneDrive file ID in storagePath field
    if (!document) {
      const attachment = await prisma.applicationAttachment.findFirst({
        where: {
          OR: [
            { id },
            { storagePath: id },
          ],
        },
      });

      if (attachment && attachment.storagePath) {
        const oneDriveId = attachment.storagePath;

        // If download or view requested, proxy the file content
        if (shouldDownload || shouldView) {
          try {
            const fileContent = await downloadFile(oneDriveId);

            // Check if it's a DOCX file - convert to HTML for inline viewing
            if (shouldView && isDocxFile(attachment.fileName, attachment.fileType)) {
              try {
                const htmlContent = await convertDocxToHtml(fileContent);
                const htmlBuffer = Buffer.from(htmlContent, "utf-8");

                return new NextResponse(htmlBuffer, {
                  headers: {
                    ...corsHeaders,
                    "Content-Type": "text/html; charset=utf-8",
                    "Content-Length": String(htmlBuffer.length),
                    "Cache-Control": "private, max-age=3600",
                  },
                });
              } catch (conversionError) {
                console.error("Failed to convert DOCX to HTML:", conversionError);
                // Fall back to returning the original file
              }
            }

            const contentDisposition = shouldDownload ? "attachment" : "inline";
            // Infer MIME type from extension if fileType is missing
            let mimeType = attachment.fileType;
            if (!mimeType) {
              const ext = attachment.fileName.split(".").pop()?.toLowerCase();
              const mimeMap: Record<string, string> = {
                pdf: "application/pdf",
                doc: "application/msword",
                docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                png: "image/png",
                jpg: "image/jpeg",
                jpeg: "image/jpeg",
                gif: "image/gif",
                txt: "text/plain",
              };
              mimeType = (ext && mimeMap[ext]) || "application/octet-stream";
            }
            return new NextResponse(fileContent.buffer as ArrayBuffer, {
              headers: {
                ...corsHeaders,
                "Content-Type": mimeType,
                "Content-Length": String(fileContent.length),
                "Content-Disposition": `${contentDisposition}; filename="${encodeURIComponent(attachment.fileName)}"`,
                "Cache-Control": "private, max-age=3600",
              },
            });
          } catch (error) {
            console.error("Failed to download attachment file:", error);
            return NextResponse.json(
              { success: false, error: "Failed to retrieve file" },
              { status: 500, headers: corsHeaders }
            );
          }
        }

        // Return file info
        try {
          const fileInfo = await getFileInfo(oneDriveId);
          const freshDownloadUrl = await getDownloadUrl(oneDriveId);

          return NextResponse.json(
            {
              success: true,
              data: {
                id: attachment.id,
                fileId: oneDriveId,
                fileName: attachment.fileName,
                fileSize: fileInfo.size || attachment.fileSize,
                mimeType: fileInfo.mimeType || attachment.fileType,
                downloadUrl: freshDownloadUrl,
                createdAt: attachment.createdAt,
                applicationId: attachment.applicationId,
              },
            },
            { headers: corsHeaders }
          );
        } catch (error) {
          console.error("Could not fetch fresh file info for attachment:", error);
          return NextResponse.json(
            { success: false, error: "Failed to fetch file info" },
            { status: 500, headers: corsHeaders }
          );
        }
      }
    }

    // If no document or attachment record found, try treating id as a direct OneDrive file ID
    // This handles cases like Candidate.resumeStoragePath which stores OneDrive IDs directly
    if (!document) {
      // Try to fetch file info from OneDrive directly
      try {
        const fileInfo = await getFileInfo(id);

        // If download or view requested, proxy the file content
        if (shouldDownload || shouldView) {
          const fileContent = await downloadFile(id);

          // Check if it's a DOCX file - convert to HTML for inline viewing
          if (shouldView && isDocxFile(fileInfo.name, fileInfo.mimeType)) {
            try {
              const htmlContent = await convertDocxToHtml(fileContent);
              const htmlBuffer = Buffer.from(htmlContent, "utf-8");

              return new NextResponse(htmlBuffer, {
                headers: {
                  ...corsHeaders,
                  "Content-Type": "text/html; charset=utf-8",
                  "Content-Length": String(htmlBuffer.length),
                  "Cache-Control": "private, max-age=3600",
                },
              });
            } catch (conversionError) {
              console.error("Failed to convert DOCX to HTML:", conversionError);
              // Fall back to returning the original file
            }
          }

          const contentDisposition = shouldDownload ? "attachment" : "inline";
          // Infer MIME type from extension if missing
          let resolvedMimeType = fileInfo.mimeType;
          if (!resolvedMimeType) {
            const ext = fileInfo.name.split(".").pop()?.toLowerCase();
            const mimeMap: Record<string, string> = {
              pdf: "application/pdf",
              doc: "application/msword",
              docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
              png: "image/png",
              jpg: "image/jpeg",
              jpeg: "image/jpeg",
            };
            resolvedMimeType = (ext && mimeMap[ext]) || "application/octet-stream";
          }
          return new NextResponse(fileContent.buffer as ArrayBuffer, {
            headers: {
              ...corsHeaders,
              "Content-Type": resolvedMimeType,
              "Content-Length": String(fileContent.length),
              "Content-Disposition": `${contentDisposition}; filename="${encodeURIComponent(fileInfo.name)}"`,
              "Cache-Control": "private, max-age=3600",
            },
          });
        }

        // Return file info
        const freshDownloadUrl = await getDownloadUrl(id);
        return NextResponse.json(
          {
            success: true,
            data: {
              id: id,
              fileId: id,
              fileName: fileInfo.name,
              fileSize: fileInfo.size,
              mimeType: fileInfo.mimeType,
              downloadUrl: freshDownloadUrl,
              webUrl: fileInfo.webUrl,
            },
          },
          { headers: corsHeaders }
        );
      } catch (oneDriveError) {
        console.error("OneDrive file not found:", oneDriveError);
        return NextResponse.json(
          { success: false, error: "File not found" },
          { status: 404, headers: corsHeaders }
        );
      }
    }

    // Get fresh download URL from OneDrive
    let freshDownloadUrl: string;
    try {
      freshDownloadUrl = await getDownloadUrl(document.oneDriveId);
    } catch (error) {
      console.error("Failed to get download URL:", error);
      return NextResponse.json(
        { success: false, error: "Failed to get file URL" },
        { status: 500, headers: corsHeaders }
      );
    }

    // Update the stored download URL
    await prisma.document.update({
      where: { id: document.id },
      data: { downloadUrl: freshDownloadUrl },
    });

    // If download requested, redirect to download URL
    if (shouldDownload) {
      return NextResponse.redirect(freshDownloadUrl);
    }

    // If view requested, proxy the file content
    if (shouldView) {
      try {
        const fileContent = await downloadFile(document.oneDriveId);

        // Check if it's a DOCX file - convert to HTML for inline viewing
        if (isDocxFile(document.fileName, document.mimeType)) {
          try {
            const htmlContent = await convertDocxToHtml(fileContent);
            const htmlBuffer = Buffer.from(htmlContent, "utf-8");

            return new NextResponse(htmlBuffer, {
              headers: {
                ...corsHeaders,
                "Content-Type": "text/html; charset=utf-8",
                "Content-Length": String(htmlBuffer.length),
                // Cache for 1 hour
                "Cache-Control": "private, max-age=3600",
              },
            });
          } catch (conversionError) {
            console.error("Failed to convert DOCX to HTML:", conversionError);
            // Fall back to returning the original file
          }
        }

        // Infer MIME type from extension if missing
        let docMimeType = document.mimeType;
        if (!docMimeType) {
          const ext = document.fileName.split(".").pop()?.toLowerCase();
          if (ext === "pdf") docMimeType = "application/pdf";
          else if (ext === "doc") docMimeType = "application/msword";
          else if (ext === "docx") docMimeType = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
          else docMimeType = "application/octet-stream";
        }
        return new NextResponse(fileContent.buffer as ArrayBuffer, {
          headers: {
            ...corsHeaders,
            "Content-Type": docMimeType,
            "Content-Length": String(fileContent.length),
            "Content-Disposition": `inline; filename="${document.fileName}"`,
            // Cache for 1 hour
            "Cache-Control": "private, max-age=3600",
          },
        });
      } catch (error) {
        console.error("Failed to download file for viewing:", error);
        return NextResponse.json(
          { success: false, error: "Failed to retrieve file" },
          { status: 500, headers: corsHeaders }
        );
      }
    }

    // Return file info with fresh download URL
    try {
      const fileInfo = await getFileInfo(document.oneDriveId);

      return NextResponse.json(
        {
          success: true,
          data: {
            id: document.id,
            fileId: document.oneDriveId,
            fileName: document.fileName,
            fileSize: fileInfo.size,
            mimeType: fileInfo.mimeType,
            webUrl: fileInfo.webUrl,
            downloadUrl: freshDownloadUrl,
            documentType: document.documentType,
            createdAt: document.createdAt,
            candidateId: document.candidateId,
            applicationId: document.applicationId,
          },
        },
        { headers: corsHeaders }
      );
    } catch (error) {
      // If we can't get file info from OneDrive, return what we have in DB
      console.warn("Could not fetch fresh file info, using cached:", error);
      return NextResponse.json(
        {
          success: true,
          data: {
            id: document.id,
            fileId: document.oneDriveId,
            fileName: document.fileName,
            fileSize: document.fileSize,
            mimeType: document.mimeType,
            webUrl: document.webUrl,
            downloadUrl: freshDownloadUrl,
            documentType: document.documentType,
            createdAt: document.createdAt,
            candidateId: document.candidateId,
            applicationId: document.applicationId,
          },
        },
        { headers: corsHeaders }
      );
    }
  } catch (error) {
    console.error("Error fetching file:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch file" },
      { status: 500, headers: corsHeaders }
    );
  }
}

/**
 * DELETE /api/files/[id]
 *
 * Delete a file from OneDrive and the database
 */
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    // Verify session
    const user = await getCurrentUser();
    if (!user?.id) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401, headers: corsHeaders }
      );
    }

    // Look up document
    let document = await prisma.document.findUnique({
      where: { id },
    });

    if (!document) {
      // Try finding by OneDrive ID
      document = await prisma.document.findUnique({
        where: { oneDriveId: id },
      });
    }

    if (!document) {
      return NextResponse.json(
        { success: false, error: "File not found" },
        { status: 404, headers: corsHeaders }
      );
    }

    // Delete from OneDrive
    try {
      await deleteFile(document.oneDriveId);
    } catch (error) {
      console.error("Failed to delete from OneDrive:", error);
      // Continue to delete from database even if OneDrive delete fails
      // (file might already be deleted from OneDrive)
    }

    // Delete from database
    await prisma.document.delete({
      where: { id: document.id },
    });

    return NextResponse.json(
      { success: true, message: "File deleted" },
      { headers: corsHeaders }
    );
  } catch (error) {
    console.error("Error deleting file:", error);
    return NextResponse.json(
      { success: false, error: "Failed to delete file" },
      { status: 500, headers: corsHeaders }
    );
  }
}
