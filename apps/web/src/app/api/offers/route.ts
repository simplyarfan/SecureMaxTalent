import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

// GET /api/offers - List all offers
export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const searchParams = request.nextUrl.searchParams;
    const status = searchParams.get("status");
    const applicationId = searchParams.get("applicationId");

    const where: Record<string, unknown> = {};

    if (status) {
      where.status = status.toUpperCase();
    }

    if (applicationId) {
      where.applicationId = applicationId;
    }

    const offers = await prisma.offer.findMany({
      where,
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
                location: true,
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
      orderBy: {
        createdAt: "desc",
      },
    });

    return NextResponse.json({ success: true, data: offers });
  } catch (error) {
    console.error("List offers error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch offers" },
      { status: 500 }
    );
  }
}

// POST /api/offers - Create a new offer
export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const body = await request.json();
    const {
      applicationId,
      salary,
      startDate,
      responseDeadline,
      benefits,
      probationPeriod,
      workingHours,
      location,
      customMessage,
      sendEmail = false,
    } = body;

    // Validate required fields
    if (!applicationId) {
      return NextResponse.json(
        { success: false, error: "Application ID is required" },
        { status: 400 }
      );
    }

    // Check if application exists
    const application = await prisma.application.findUnique({
      where: { id: applicationId },
      include: {
        job: true,
        candidate: true,
      },
    });

    if (!application) {
      return NextResponse.json(
        { success: false, error: "Application not found" },
        { status: 404 }
      );
    }

    // Check if an active offer already exists for this application
    const existingOffer = await prisma.offer.findFirst({
      where: {
        applicationId,
        status: { in: ["PENDING", "ACCEPTED"] },
      },
    });

    if (existingOffer) {
      return NextResponse.json(
        { success: false, error: "An active offer already exists for this application" },
        { status: 400 }
      );
    }

    // Create the offer with correct field names matching Prisma schema
    const offer = await prisma.offer.create({
      data: {
        applicationId,
        createdById: user.id,
        status: "DRAFT",
        salary: salary || null,
        startDate: startDate ? new Date(startDate) : null,
        acceptanceDeadline: responseDeadline ? new Date(responseDeadline) : null,
        benefitsSummary: benefits || null,
        probationPeriod: probationPeriod || null,
        workingHours: workingHours || null,
        workLocation: location || null,
        additionalNotes: customMessage || null,
      },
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
      },
    });

    // Update application status to OFFER
    await prisma.application.update({
      where: { id: applicationId },
      data: { status: "OFFER" },
    });

    // If sendEmail is true, send the offer letter (will be implemented with email routes)
    if (sendEmail) {
      // This will be handled by the email sending route
      // Mark offer as pending (sent)
      await prisma.offer.update({
        where: { id: offer.id },
        data: { status: "PENDING", sentAt: new Date() },
      });
    }

    return NextResponse.json({ success: true, data: offer }, { status: 201 });
  } catch (error) {
    console.error("Create offer error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to create offer" },
      { status: 500 }
    );
  }
}
