import { NextResponse } from "next/server";
import { getSession } from "@/lib/portal-auth";
import prisma from "@/lib/db";

// DELETE /api/portal/candidate-profile/[companyId]/attachments/[attachmentId] - Delete attachment
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ companyId: string; attachmentId: string }> }
) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json(
        { success: false, error: "Not authenticated" },
        { status: 401 }
      );
    }

    const { companyId, attachmentId } = await params;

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

    // Find attachment and verify ownership
    const attachment = await prisma.attachment.findFirst({
      where: {
        id: attachmentId,
        candidateId: candidate.id,
      },
    });

    if (!attachment) {
      return NextResponse.json(
        { success: false, error: "Attachment not found" },
        { status: 404 }
      );
    }

    // TODO: Delete file from cloud storage using attachment.storagePath

    // Delete attachment record
    await prisma.attachment.delete({
      where: { id: attachmentId },
    });

    return NextResponse.json({
      success: true,
      message: "Attachment deleted successfully",
    });
  } catch (error) {
    console.error("Error deleting attachment:", error);
    return NextResponse.json(
      { success: false, error: "Failed to delete attachment" },
      { status: 500 }
    );
  }
}

// GET /api/portal/candidate-profile/[companyId]/attachments/[attachmentId] - Get single attachment
export async function GET(
  request: Request,
  { params }: { params: Promise<{ companyId: string; attachmentId: string }> }
) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json(
        { success: false, error: "Not authenticated" },
        { status: 401 }
      );
    }

    const { companyId, attachmentId } = await params;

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

    // Find attachment
    const attachment = await prisma.attachment.findFirst({
      where: {
        id: attachmentId,
        candidateId: candidate.id,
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

    if (!attachment) {
      return NextResponse.json(
        { success: false, error: "Attachment not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: attachment,
    });
  } catch (error) {
    console.error("Error fetching attachment:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch attachment" },
      { status: 500 }
    );
  }
}
