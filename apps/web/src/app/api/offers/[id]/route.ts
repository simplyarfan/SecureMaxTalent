import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

// GET /api/offers/[id] - Get a specific offer
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { id } = await params;

    const offer = await prisma.offer.findUnique({
      where: { id },
      include: {
        application: {
          include: {
            candidate: {
              select: {
                id: true,
                fullName: true,
                email: true,
                phone: true,
              },
            },
            job: {
              select: {
                id: true,
                title: true,
                department: true,
                location: true,
                employmentType: true,
              },
            },
          },
        },
        createdBy: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
      },
    });

    if (!offer) {
      return NextResponse.json(
        { success: false, error: "Offer not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, data: offer });
  } catch (error) {
    console.error("Get offer error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch offer" },
      { status: 500 }
    );
  }
}

// PATCH /api/offers/[id] - Update an offer
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { id } = await params;
    const body = await request.json();

    // Check if offer exists
    const existingOffer = await prisma.offer.findUnique({
      where: { id },
    });

    if (!existingOffer) {
      return NextResponse.json(
        { success: false, error: "Offer not found" },
        { status: 404 }
      );
    }

    // Don't allow updates to accepted/declined offers (except for marking as archived)
    if (
      existingOffer.status === "ACCEPTED" ||
      existingOffer.status === "DECLINED"
    ) {
      if (body.status !== "archived") {
        return NextResponse.json(
          { success: false, error: "Cannot update a finalized offer" },
          { status: 400 }
        );
      }
    }

    // Build update data - map API field names to database column names
    const updateData: Record<string, unknown> = {};

    if (body.salary !== undefined) updateData.salary = body.salary || null;
    if (body.startDate !== undefined)
      updateData.startDate = body.startDate ? new Date(body.startDate) : null;
    // Map responseDeadline from API to acceptanceDeadline in DB
    if (body.responseDeadline !== undefined)
      updateData.acceptanceDeadline = body.responseDeadline
        ? new Date(body.responseDeadline)
        : null;
    // Also accept acceptanceDeadline directly
    if (body.acceptanceDeadline !== undefined)
      updateData.acceptanceDeadline = body.acceptanceDeadline
        ? new Date(body.acceptanceDeadline)
        : null;
    // Map benefits from API to benefitsSummary in DB
    if (body.benefits !== undefined) updateData.benefitsSummary = body.benefits || null;
    if (body.benefitsSummary !== undefined) updateData.benefitsSummary = body.benefitsSummary || null;
    if (body.probationPeriod !== undefined)
      updateData.probationPeriod = body.probationPeriod || null;
    if (body.workingHours !== undefined)
      updateData.workingHours = body.workingHours || null;
    // Map location from API to workLocation in DB
    if (body.location !== undefined) updateData.workLocation = body.location || null;
    if (body.workLocation !== undefined) updateData.workLocation = body.workLocation || null;
    // Map customMessage from API to additionalNotes in DB
    if (body.customMessage !== undefined)
      updateData.additionalNotes = body.customMessage || null;
    if (body.additionalNotes !== undefined)
      updateData.additionalNotes = body.additionalNotes || null;
    if (body.status !== undefined) {
      updateData.status = body.status;

      // Update timestamps based on status
      if (body.status === "PENDING" && !existingOffer.sentAt) {
        updateData.sentAt = new Date();
      } else if (body.status === "SENT" && !existingOffer.sentAt) {
        updateData.sentAt = new Date();
      } else if (body.status === "ACCEPTED") {
        updateData.respondedAt = new Date();
      } else if (body.status === "DECLINED") {
        updateData.respondedAt = new Date();
      }
    }

    const offer = await prisma.offer.update({
      where: { id },
      data: updateData,
      include: {
        application: {
          include: {
            candidate: {
              select: {
                id: true,
                fullName: true,
                email: true,
              },
            },
            job: {
              select: {
                id: true,
                title: true,
                department: true,
              },
            },
          },
        },
        createdBy: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
      },
    });

    // Update application status based on offer status
    if (body.status === "ACCEPTED") {
      await prisma.application.update({
        where: { id: existingOffer.applicationId },
        data: { status: "HIRED" },
      });
    } else if (body.status === "DECLINED") {
      await prisma.application.update({
        where: { id: existingOffer.applicationId },
        data: { status: "REJECTED" },
      });
    }

    return NextResponse.json({ success: true, data: offer });
  } catch (error) {
    console.error("Update offer error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update offer" },
      { status: 500 }
    );
  }
}

// DELETE /api/offers/[id] - Delete an offer (only drafts)
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { id } = await params;

    const offer = await prisma.offer.findUnique({
      where: { id },
    });

    if (!offer) {
      return NextResponse.json(
        { success: false, error: "Offer not found" },
        { status: 404 }
      );
    }

    // Only allow deleting draft offers
    if (offer.status !== "DRAFT") {
      return NextResponse.json(
        { success: false, error: "Only draft offers can be deleted" },
        { status: 400 }
      );
    }

    await prisma.offer.delete({
      where: { id },
    });

    return NextResponse.json({ success: true, message: "Offer deleted" });
  } catch (error) {
    console.error("Delete offer error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to delete offer" },
      { status: 500 }
    );
  }
}
