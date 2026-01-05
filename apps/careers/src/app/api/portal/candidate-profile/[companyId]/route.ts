import { NextResponse } from "next/server";
import { getSession, getCurrentAccount } from "@/lib/portal-auth";
import prisma from "@/lib/db";

// GET /api/portal/candidate-profile/[companyId] - Get candidate profile for a company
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

    const candidate = await prisma.candidate.findFirst({
      where: {
        accountId: session.accountId,
        companyId,
      },
      include: {
        company: {
          select: {
            id: true,
            name: true,
            logoUrl: true,
          },
        },
        attachments: {
          select: {
            id: true,
            fileName: true,
            fileType: true,
            fileSize: true,
            fileUrl: true,
            createdAt: true,
          },
          orderBy: { createdAt: "desc" },
        },
        applications: {
          select: {
            id: true,
            status: true,
            createdAt: true,
            job: {
              select: {
                id: true,
                title: true,
              },
            },
          },
          orderBy: { createdAt: "desc" },
        },
      },
    });

    return NextResponse.json({
      success: true,
      data: candidate,
    });
  } catch (error) {
    console.error("Error fetching candidate profile:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch candidate profile" },
      { status: 500 }
    );
  }
}

// POST /api/portal/candidate-profile/[companyId] - Create candidate profile for a company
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
    const body = await request.json();

    // Get account info
    const account = await getCurrentAccount();
    if (!account) {
      return NextResponse.json(
        { success: false, error: "Account not found" },
        { status: 404 }
      );
    }

    // Check if company exists
    const company = await prisma.company.findUnique({
      where: { id: companyId },
    });

    if (!company) {
      return NextResponse.json(
        { success: false, error: "Company not found" },
        { status: 404 }
      );
    }

    // Check if candidate already exists for this company
    const existingCandidate = await prisma.candidate.findFirst({
      where: {
        accountId: session.accountId,
        companyId,
      },
    });

    if (existingCandidate) {
      return NextResponse.json(
        { success: false, error: "Profile already exists for this company" },
        { status: 409 }
      );
    }

    // Extract profile fields from body
    const {
      phone,
      location,
      linkedinUrl,
      portfolioUrl,
      skills,
      experienceYears,
      currentTitle,
      currentCompany,
      summary,
    } = body;

    // Create candidate profile
    const candidate = await prisma.candidate.create({
      data: {
        email: account.email,
        fullName: account.fullName,
        phone: phone || account.phone,
        location,
        linkedinUrl,
        portfolioUrl,
        skills: skills || [],
        experienceYears,
        currentTitle,
        currentCompany,
        summary,
        source: "Career Site",
        companyId,
        accountId: session.accountId,
      },
      include: {
        company: {
          select: {
            id: true,
            name: true,
            logoUrl: true,
          },
        },
        attachments: true,
      },
    });

    return NextResponse.json({
      success: true,
      data: candidate,
      message: "Profile created successfully",
    });
  } catch (error) {
    console.error("Error creating candidate profile:", error);
    return NextResponse.json(
      { success: false, error: "Failed to create candidate profile" },
      { status: 500 }
    );
  }
}

// PATCH /api/portal/candidate-profile/[companyId] - Update candidate profile
export async function PATCH(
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
    const body = await request.json();

    // Find existing candidate
    const existingCandidate = await prisma.candidate.findFirst({
      where: {
        accountId: session.accountId,
        companyId,
      },
    });

    if (!existingCandidate) {
      return NextResponse.json(
        { success: false, error: "Profile not found" },
        { status: 404 }
      );
    }

    // Extract updatable fields
    const {
      phone,
      location,
      linkedinUrl,
      portfolioUrl,
      skills,
      experienceYears,
      currentTitle,
      currentCompany,
      summary,
    } = body;

    // Update candidate profile
    const candidate = await prisma.candidate.update({
      where: { id: existingCandidate.id },
      data: {
        ...(phone !== undefined && { phone }),
        ...(location !== undefined && { location }),
        ...(linkedinUrl !== undefined && { linkedinUrl }),
        ...(portfolioUrl !== undefined && { portfolioUrl }),
        ...(skills !== undefined && { skills }),
        ...(experienceYears !== undefined && { experienceYears }),
        ...(currentTitle !== undefined && { currentTitle }),
        ...(currentCompany !== undefined && { currentCompany }),
        ...(summary !== undefined && { summary }),
      },
      include: {
        company: {
          select: {
            id: true,
            name: true,
            logoUrl: true,
          },
        },
        attachments: {
          select: {
            id: true,
            fileName: true,
            fileType: true,
            fileSize: true,
            fileUrl: true,
            createdAt: true,
          },
        },
      },
    });

    return NextResponse.json({
      success: true,
      data: candidate,
      message: "Profile updated successfully",
    });
  } catch (error) {
    console.error("Error updating candidate profile:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update candidate profile" },
      { status: 500 }
    );
  }
}

// DELETE /api/portal/candidate-profile/[companyId] - Delete candidate profile
export async function DELETE(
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

    // Find existing candidate
    const existingCandidate = await prisma.candidate.findFirst({
      where: {
        accountId: session.accountId,
        companyId,
      },
      include: {
        applications: {
          select: {
            id: true,
            status: true,
          },
        },
      },
    });

    if (!existingCandidate) {
      return NextResponse.json(
        { success: false, error: "Profile not found" },
        { status: 404 }
      );
    }

    // Check for applications in restricted stages
    const restrictedStatuses = ["SCREENING", "INTERVIEW", "OFFER"];
    const hasRestrictedApplications = existingCandidate.applications.some(
      (app) => restrictedStatuses.includes(app.status)
    );

    if (hasRestrictedApplications) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Cannot delete profile while you have applications in review, interview, or offer stages. Please withdraw those applications first.",
        },
        { status: 400 }
      );
    }

    // Delete attachments first (cascade should handle this, but being explicit)
    await prisma.attachment.deleteMany({
      where: { candidateId: existingCandidate.id },
    });

    // Delete applications
    await prisma.application.deleteMany({
      where: { candidateId: existingCandidate.id },
    });

    // Delete candidate profile
    await prisma.candidate.delete({
      where: { id: existingCandidate.id },
    });

    return NextResponse.json({
      success: true,
      message: "Profile deleted successfully",
    });
  } catch (error) {
    console.error("Error deleting candidate profile:", error);
    return NextResponse.json(
      { success: false, error: "Failed to delete candidate profile" },
      { status: 500 }
    );
  }
}
