import { NextResponse } from "next/server";
import prisma from "@/lib/db";

// GET /api/onboarding-templates - Get all onboarding task templates
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const companyId = searchParams.get("companyId");

    const templates = await prisma.onboardingTaskTemplate.findMany({
      where: {
        isActive: true,
        ...(companyId ? { companyId } : {}),
      },
      orderBy: { order: "asc" },
    });

    return NextResponse.json({
      success: true,
      data: templates,
    });
  } catch (error) {
    console.error("Error fetching onboarding templates:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch templates" },
      { status: 500 }
    );
  }
}

// POST /api/onboarding-templates - Create onboarding task template
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      title,
      description,
      type,
      daysFromStart,
      isRequired,
      order,
      companyId,
    } = body;

    if (!title) {
      return NextResponse.json(
        { success: false, error: "Template title is required" },
        { status: 400 }
      );
    }

    if (!companyId) {
      return NextResponse.json(
        { success: false, error: "Company ID is required" },
        { status: 400 }
      );
    }

    // Get next order if not specified
    let templateOrder = order;
    if (templateOrder === undefined) {
      const lastTemplate = await prisma.onboardingTaskTemplate.findFirst({
        where: { companyId },
        orderBy: { order: "desc" },
      });
      templateOrder = (lastTemplate?.order || 0) + 1;
    }

    const template = await prisma.onboardingTaskTemplate.create({
      data: {
        title,
        description,
        type: type || "CUSTOM",
        daysFromStart: daysFromStart || null,
        isRequired: isRequired !== false,
        order: templateOrder,
        companyId,
        isActive: true,
      },
    });

    return NextResponse.json({
      success: true,
      data: template,
    });
  } catch (error) {
    console.error("Error creating onboarding template:", error);
    return NextResponse.json(
      { success: false, error: "Failed to create template" },
      { status: 500 }
    );
  }
}
