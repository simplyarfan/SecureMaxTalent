import { NextResponse } from "next/server";
import { getSession } from "@/lib/portal-auth";
import prisma from "@/lib/db";

const MAX_ATTACHMENTS = 3;
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
const ALLOWED_FILE_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "image/jpeg",
  "image/png",
];

// GET /api/portal/candidate-profile/[companyId]/attachments - List attachments
export async function GET(
  request: Request,
  { params }: { params: Promise<{ companyId: string }> }
) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json(
        { success: false, error: "Not authenticated" },
        { status: 401 }
      );
    }

    const { companyId } = await params;

    // Find candidate for this company
    const candidate = await prisma.candidate.findFirst({
      where: {
        accountId: session.accountId,
        companyId,
      },
    });

    if (!candidate) {
      return NextResponse.json(
        { success: false, error: "Profile not found" },
        { status: 404 }
      );
    }

    const attachments = await prisma.attachment.findMany({
      where: { candidateId: candidate.id },
      select: {
        id: true,
        fileName: true,
        fileType: true,
        fileSize: true,
        fileUrl: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({
      success: true,
      data: attachments,
      meta: {
        count: attachments.length,
        maxAllowed: MAX_ATTACHMENTS,
        canUploadMore: attachments.length < MAX_ATTACHMENTS,
      },
    });
  } catch (error) {
    console.error("Error fetching attachments:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch attachments" },
      { status: 500 }
    );
  }
}

// POST /api/portal/candidate-profile/[companyId]/attachments - Upload attachment
export async function POST(
  request: Request,
  { params }: { params: Promise<{ companyId: string }> }
) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json(
        { success: false, error: "Not authenticated" },
        { status: 401 }
      );
    }

    const { companyId } = await params;

    // Find candidate for this company
    const candidate = await prisma.candidate.findFirst({
      where: {
        accountId: session.accountId,
        companyId,
      },
      include: {
        _count: {
          select: { attachments: true },
        },
      },
    });

    if (!candidate) {
      return NextResponse.json(
        { success: false, error: "Profile not found. Please create a profile first." },
        { status: 404 }
      );
    }

    // Check attachment limit
    if (candidate._count.attachments >= MAX_ATTACHMENTS) {
      return NextResponse.json(
        {
          success: false,
          error: `Maximum ${MAX_ATTACHMENTS} attachments allowed. Please delete an existing attachment first.`,
        },
        { status: 400 }
      );
    }

    // Parse form data
    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    const fileType = formData.get("fileType") as string | null; // "resume", "cover_letter", "portfolio", "certificate", "other"

    if (!file) {
      return NextResponse.json(
        { success: false, error: "No file provided" },
        { status: 400 }
      );
    }

    // Validate file size
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { success: false, error: "File size must be less than 10MB" },
        { status: 400 }
      );
    }

    // Validate file type
    if (!ALLOWED_FILE_TYPES.includes(file.type)) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid file type. Allowed: PDF, DOC, DOCX, JPG, PNG",
        },
        { status: 400 }
      );
    }

    // Generate a unique filename
    const timestamp = Date.now();
    const sanitizedName = file.name.replace(/[^a-zA-Z0-9.-]/g, "_");
    const storagePath = `candidates/${candidate.id}/${timestamp}_${sanitizedName}`;

    // In a real implementation, you would upload to cloud storage (S3, Supabase, etc.)
    // For now, we'll create a placeholder URL
    // TODO: Implement actual file upload to cloud storage
    const fileUrl = `/uploads/${storagePath}`;

    // Create attachment record
    const attachment = await prisma.attachment.create({
      data: {
        candidateId: candidate.id,
        fileName: file.name,
        fileType: fileType || "other",
        fileSize: file.size,
        fileUrl,
        storagePath,
        uploadedById: session.accountId,
      },
      select: {
        id: true,
        fileName: true,
        fileType: true,
        fileSize: true,
        fileUrl: true,
        createdAt: true,
      },
    });

    return NextResponse.json({
      success: true,
      data: attachment,
      message: "File uploaded successfully",
    });
  } catch (error) {
    console.error("Error uploading attachment:", error);
    return NextResponse.json(
      { success: false, error: "Failed to upload attachment" },
      { status: 500 }
    );
  }
}
