import { NextResponse } from "next/server";
import { getSession } from "@/lib/portal-auth";
import prisma from "@/lib/db";

// GET /api/portal/my-profile/certifications - Get all certifications
export async function GET() {
  try {
    const session = await getSession();

    if (!session) {
      return NextResponse.json(
        { success: false, error: "Not authenticated" },
        { status: 401 }
      );
    }

    const certifications = await prisma.candidateAccountCertification.findMany({
      where: { accountId: session.accountId },
      orderBy: { issueDate: "desc" },
    });

    return NextResponse.json({
      success: true,
      data: certifications,
    });
  } catch (error) {
    console.error("Error fetching certifications:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch certifications" },
      { status: 500 }
    );
  }
}

// POST /api/portal/my-profile/certifications - Add new certification
export async function POST(request: Request) {
  try {
    const session = await getSession();

    if (!session) {
      return NextResponse.json(
        { success: false, error: "Not authenticated" },
        { status: 401 }
      );
    }

    const body = await request.json();
    const { name, issuer, issueDate, expiryDate, credentialId, credentialUrl } = body;

    // Validate required fields
    if (!name || !name.trim()) {
      return NextResponse.json(
        { success: false, error: "Certification name is required" },
        { status: 400 }
      );
    }

    const certification = await prisma.candidateAccountCertification.create({
      data: {
        accountId: session.accountId,
        name: name.trim(),
        issuer: issuer?.trim() || null,
        issueDate: issueDate ? new Date(issueDate) : null,
        expiryDate: expiryDate ? new Date(expiryDate) : null,
        credentialId: credentialId?.trim() || null,
        credentialUrl: credentialUrl?.trim() || null,
      },
    });

    return NextResponse.json({
      success: true,
      data: certification,
    });
  } catch (error) {
    console.error("Error creating certification:", error);
    return NextResponse.json(
      { success: false, error: "Failed to add certification" },
      { status: 500 }
    );
  }
}

// PUT /api/portal/my-profile/certifications - Update all certifications (bulk replace)
export async function PUT(request: Request) {
  try {
    const session = await getSession();

    if (!session) {
      return NextResponse.json(
        { success: false, error: "Not authenticated" },
        { status: 401 }
      );
    }

    const body = await request.json();
    const { certifications } = body;

    if (!Array.isArray(certifications)) {
      return NextResponse.json(
        { success: false, error: "Certifications must be an array" },
        { status: 400 }
      );
    }

    // Delete existing and create new
    await prisma.$transaction(async (tx) => {
      await tx.candidateAccountCertification.deleteMany({
        where: { accountId: session.accountId },
      });

      if (certifications.length > 0) {
        await tx.candidateAccountCertification.createMany({
          data: certifications.map((cert: {
            name: string;
            issuer?: string;
            issueDate?: string;
            expiryDate?: string;
            credentialId?: string;
            credentialUrl?: string;
          }) => ({
            accountId: session.accountId,
            name: cert.name?.trim() || "Unknown",
            issuer: cert.issuer?.trim() || null,
            issueDate: cert.issueDate ? new Date(cert.issueDate) : null,
            expiryDate: cert.expiryDate ? new Date(cert.expiryDate) : null,
            credentialId: cert.credentialId?.trim() || null,
            credentialUrl: cert.credentialUrl?.trim() || null,
          })),
        });
      }
    });

    const updatedCertifications = await prisma.candidateAccountCertification.findMany({
      where: { accountId: session.accountId },
      orderBy: { issueDate: "desc" },
    });

    return NextResponse.json({
      success: true,
      data: updatedCertifications,
    });
  } catch (error) {
    console.error("Error updating certifications:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update certifications" },
      { status: 500 }
    );
  }
}

// DELETE /api/portal/my-profile/certifications - Delete certification by id (query param)
export async function DELETE(request: Request) {
  try {
    const session = await getSession();

    if (!session) {
      return NextResponse.json(
        { success: false, error: "Not authenticated" },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const certificationId = searchParams.get("id");

    if (!certificationId) {
      return NextResponse.json(
        { success: false, error: "Certification ID is required" },
        { status: 400 }
      );
    }

    // Verify ownership
    const certification = await prisma.candidateAccountCertification.findFirst({
      where: {
        id: certificationId,
        accountId: session.accountId,
      },
    });

    if (!certification) {
      return NextResponse.json(
        { success: false, error: "Certification not found" },
        { status: 404 }
      );
    }

    await prisma.candidateAccountCertification.delete({
      where: { id: certificationId },
    });

    return NextResponse.json({
      success: true,
      message: "Certification deleted",
    });
  } catch (error) {
    console.error("Error deleting certification:", error);
    return NextResponse.json(
      { success: false, error: "Failed to delete certification" },
      { status: 500 }
    );
  }
}
