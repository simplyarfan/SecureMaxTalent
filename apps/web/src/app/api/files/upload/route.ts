import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/db";
import {
  uploadCandidateFile,
  uploadApplicationFile,
  generateVisitorId,
} from "@/lib/onedrive";
import { DocumentType } from "@prisma/client";

// Max file size: 10MB
const MAX_FILE_SIZE = 10 * 1024 * 1024;

// Allowed file types
const ALLOWED_MIME_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "text/plain",
  "image/jpeg",
  "image/png",
];

// CORS headers for cross-origin requests from careers app
const corsHeaders = {
  "Access-Control-Allow-Origin": process.env.NEXT_PUBLIC_CAREERS_URL || "http://localhost:3000",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Allow-Credentials": "true",
};

// Handle OPTIONS preflight request
export async function OPTIONS() {
  return new NextResponse(null, { status: 200, headers: corsHeaders });
}

/**
 * POST /api/files/upload
 *
 * Upload a file to OneDrive and create a Document record
 *
 * Body (FormData):
 * - file: File to upload
 * - type: "candidate" | "application" (required)
 * - documentType: "CV" | "COVER_LETTER" | "PORTFOLIO" | "CERTIFICATE" | "ID_DOCUMENT" | "OTHER"
 * - candidateId: Candidate ID (required if type is "candidate")
 * - jobId: Job ID (required if type is "application")
 * - applicationId: Application ID (optional, to link document to existing application)
 * - visitorId: Visitor ID for anonymous applications (optional, will be generated if not provided)
 */
export async function POST(request: Request) {
  try {
    // Parse form data
    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    const type = formData.get("type") as string;
    const documentType = (formData.get("documentType") as string) || "CV";
    const candidateId = formData.get("candidateId") as string | null;
    const jobId = formData.get("jobId") as string | null;
    const applicationId = formData.get("applicationId") as string | null;
    let visitorId = formData.get("visitorId") as string | null;

    // Validate file
    if (!file) {
      return NextResponse.json(
        { success: false, error: "No file provided" },
        { status: 400, headers: corsHeaders }
      );
    }

    // Check file size
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { success: false, error: "File size exceeds 10MB limit" },
        { status: 400, headers: corsHeaders }
      );
    }

    // Check file type
    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
      return NextResponse.json(
        {
          success: false,
          error: `File type not allowed. Allowed types: PDF, DOC, DOCX, TXT, JPG, PNG`,
        },
        { status: 400, headers: corsHeaders }
      );
    }

    // Validate type
    if (!type || !["candidate", "application"].includes(type)) {
      return NextResponse.json(
        { success: false, error: "Invalid type. Must be 'candidate' or 'application'" },
        { status: 400, headers: corsHeaders }
      );
    }

    // Validate document type
    const validDocTypes: DocumentType[] = [
      "CV",
      "COVER_LETTER",
      "PORTFOLIO",
      "CERTIFICATE",
      "ID_DOCUMENT",
      "OTHER",
    ];
    if (!validDocTypes.includes(documentType as DocumentType)) {
      return NextResponse.json(
        { success: false, error: `Invalid documentType. Must be one of: ${validDocTypes.join(", ")}` },
        { status: 400, headers: corsHeaders }
      );
    }

    // For candidate uploads, verify authentication and candidate ownership
    if (type === "candidate") {
      if (!candidateId) {
        return NextResponse.json(
          { success: false, error: "candidateId is required for candidate uploads" },
          { status: 400, headers: corsHeaders }
        );
      }

      // Check session (for HR users uploading on behalf of candidates)
      const session = await getServerSession(authOptions);
      if (!session?.user?.id) {
        return NextResponse.json(
          { success: false, error: "Unauthorized" },
          { status: 401, headers: corsHeaders }
        );
      }

      // Verify candidate exists
      const candidate = await prisma.candidate.findUnique({
        where: { id: candidateId },
        select: { id: true, companyId: true },
      });

      if (!candidate) {
        return NextResponse.json(
          { success: false, error: "Candidate not found" },
          { status: 404, headers: corsHeaders }
        );
      }
    }

    // For application uploads, just need jobId
    if (type === "application") {
      if (!jobId) {
        return NextResponse.json(
          { success: false, error: "jobId is required for application uploads" },
          { status: 400, headers: corsHeaders }
        );
      }

      // Verify job exists
      const job = await prisma.job.findUnique({
        where: { id: jobId },
        select: { id: true },
      });

      if (!job) {
        return NextResponse.json(
          { success: false, error: "Job not found" },
          { status: 404, headers: corsHeaders }
        );
      }

      // Generate visitor ID if not provided
      if (!visitorId) {
        visitorId = generateVisitorId();
      }
    }

    // Convert file to buffer
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // Upload to OneDrive
    let uploadResult;
    try {
      if (type === "candidate") {
        uploadResult = await uploadCandidateFile(
          buffer,
          file.name,
          candidateId!,
          documentType.toLowerCase(),
          file.type
        );
      } else {
        uploadResult = await uploadApplicationFile(
          buffer,
          file.name,
          jobId!,
          visitorId!,
          documentType.toLowerCase(),
          file.type
        );
      }
    } catch (uploadError) {
      console.error("OneDrive upload error:", uploadError);
      return NextResponse.json(
        { success: false, error: "Failed to upload file to storage" },
        { status: 500, headers: corsHeaders }
      );
    }

    // Create Document record in database
    const document = await prisma.document.create({
      data: {
        oneDriveId: uploadResult.fileId,
        fileName: uploadResult.fileName,
        fileSize: uploadResult.fileSize,
        mimeType: uploadResult.mimeType,
        webUrl: uploadResult.webUrl,
        downloadUrl: uploadResult.downloadUrl,
        folderPath: uploadResult.folderPath,
        documentType: documentType as DocumentType,
        candidateId: type === "candidate" ? candidateId : null,
        applicationId: applicationId || null,
      },
    });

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
          downloadUrl: document.downloadUrl,
          documentType: document.documentType,
          visitorId: type === "application" ? visitorId : undefined,
        },
      },
      { headers: corsHeaders }
    );
  } catch (error) {
    console.error("Error uploading file:", error);
    return NextResponse.json(
      { success: false, error: "Failed to upload file" },
      { status: 500, headers: corsHeaders }
    );
  }
}
