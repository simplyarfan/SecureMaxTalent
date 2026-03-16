import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { calculatePercentile } from "@/lib/ai-match-scorer";
import type { ApplicationStatus } from "@prisma/client";

// GET /api/applications/[id] - Get application by ID (supports both guest and registered candidates)
export async function GET(
  request: Request,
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

    // Find the application by ID with all related data
    const application = await prisma.application.findUnique({
      where: { id },
      include: {
        job: {
          select: {
            id: true,
            title: true,
            description: true,
            department: true,
            location: true,
            employmentType: true,
            salaryMin: true,
            salaryMax: true,
            requirements: true,
            status: true,
            companyId: true,
          },
        },
        candidate: {
          select: {
            id: true,
            fullName: true,
            email: true,
            phone: true,
            linkedinUrl: true,
            portfolioUrl: true,
            location: true,
            resumeUrl: true,
            resumeFileName: true,
            currentTitle: true,
            currentCompany: true,
            experienceYears: true,
            skills: true,
            summary: true,
            experience: true,
            education: true,
            addedBy: {
              select: {
                id: true,
                fullName: true,
                role: true,
              },
            },
          },
        },
        guestApplicant: true,
        attachments: {
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            displayName: true,
            fileName: true,
            fileType: true,
            fileSize: true,
            fileUrl: true,
            createdAt: true,
          },
        },
        documents: {
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            fileName: true,
            documentType: true,
            downloadUrl: true,
            webUrl: true,
            fileSize: true,
            mimeType: true,
            createdAt: true,
          },
        },
        aiMatchScore: true,
        interviews: {
          orderBy: { scheduledAt: "desc" },
          include: {
            interviewer: {
              select: {
                id: true,
                fullName: true,
                avatarUrl: true,
              },
            },
          },
        },
        notes: {
          orderBy: { createdAt: "desc" },
          include: {
            user: {
              select: {
                id: true,
                fullName: true,
                avatarUrl: true,
              },
            },
          },
        },
        emailLogs: {
          orderBy: { sentAt: "desc" },
          include: {
            sentBy: {
              select: {
                id: true,
                fullName: true,
                avatarUrl: true,
              },
            },
          },
        },
      },
    });

    if (!application) {
      return NextResponse.json(
        { success: false, error: "Application not found" },
        { status: 404 }
      );
    }

    // Verify company isolation - user can only access applications for their company's jobs
    if (application.job.companyId !== user.companyId) {
      return NextResponse.json(
        { success: false, error: "Application not found" },
        { status: 404 }
      );
    }

    // Get activities for this application
    const rawActivities = await prisma.activity.findMany({
      where: { applicationId: application.id },
      include: {
        user: {
          select: { id: true, fullName: true, avatarUrl: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    const activities = rawActivities.map((activity) => ({
      id: activity.id,
      type: activity.action,
      description: activity.action.replace(/_/g, " "),
      timestamp: activity.createdAt.toISOString(),
      user: activity.user?.fullName,
    }));

    // Get linked applications (other jobs this candidate/guest has applied to)
    const linkedApplications = application.candidateId
      ? await prisma.application.findMany({
          where: {
            candidateId: application.candidateId,
            id: { not: application.id },
          },
          include: {
            job: {
              select: {
                id: true,
                title: true,
                department: true,
                location: true,
                status: true,
              },
            },
          },
          orderBy: { createdAt: "desc" },
        })
      : application.guestApplicantId
      ? await prisma.application.findMany({
          where: {
            guestApplicantId: application.guestApplicantId,
            id: { not: application.id },
          },
          include: {
            job: {
              select: {
                id: true,
                title: true,
                department: true,
                location: true,
                status: true,
              },
            },
          },
          orderBy: { createdAt: "desc" },
        })
      : [];

    // Determine if this is a legacy guest application (old records without candidateId)
    const isLegacyGuest = !application.candidateId && !!application.guestApplicantId;

    // Build candidate data - new guest apps have Candidate records, legacy ones use guestApplicant
    const guestParsedData = isLegacyGuest
      ? (application.guestApplicant?.parsedData as Record<string, unknown> | null)
      : null;

    const candidateData = isLegacyGuest
      ? {
          id: application.guestApplicant?.id || "",
          fullName: application.guestApplicant?.fullName || "",
          email: application.guestApplicant?.email || "",
          phone: application.guestApplicant?.phone || null,
          location: application.guestApplicant?.location || null,
          linkedinUrl: application.guestApplicant?.linkedinUrl || null,
          portfolioUrl: application.guestApplicant?.portfolioUrl || null,
          currentTitle: (guestParsedData?.currentTitle as string) || null,
          currentCompany: (guestParsedData?.currentCompany as string) || null,
          experienceYears: (guestParsedData?.experienceYears as number) || null,
          skills: (guestParsedData?.skills as string[]) || [],
          summary: (guestParsedData?.summary as string) || null,
        }
      : {
          id: application.candidate?.id || "",
          fullName: application.candidate?.fullName || "",
          email: application.candidate?.email || "",
          phone: application.candidate?.phone || null,
          location: application.candidate?.location || null,
          linkedinUrl: application.candidate?.linkedinUrl || null,
          portfolioUrl: application.candidate?.portfolioUrl || null,
          currentTitle: application.candidate?.currentTitle || null,
          currentCompany: application.candidate?.currentCompany || null,
          experienceYears: application.candidate?.experienceYears || null,
          skills: application.candidate?.skills || [],
          resumeUrl: application.candidate?.resumeUrl || null,
        };

    // Get resume URL - for legacy guests, fall back to documents/guestApplicant fields
    const cvDocument = application.documents?.find(
      (doc) => doc.documentType === "CV"
    );
    const resumeUrl = isLegacyGuest
      ? cvDocument?.downloadUrl || cvDocument?.webUrl || application.guestApplicant?.cvFileUrl || null
      : application.candidate?.resumeUrl || null;

    // Calculate percentile ranking if we have a score
    let percentile: number | null = null;
    if (application.aiMatchScore?.overallScore) {
      percentile = await calculatePercentile(
        prisma,
        application.job.id,
        application.aiMatchScore.overallScore
      );
    }

    return NextResponse.json({
      success: true,
      data: {
        id: application.id,
        status: application.status,
        matchScore: application.aiMatchScore?.overallScore || null,
        source: application.source,
        appliedAt: application.createdAt,
        createdAt: application.createdAt,
        updatedAt: application.updatedAt,
        rejectedAt: application.rejectedAt,
        rejectedAtStage: application.rejectedAtStage,
        rejectionEmailSentAt: application.rejectionEmailSentAt,
        isGuest: isLegacyGuest,
        job: application.job,
        candidate: {
          ...candidateData,
          resumeUrl,
          experience: isLegacyGuest
            ? (guestParsedData?.experience as unknown[]) || []
            : application.candidate?.experience || [],
          education: isLegacyGuest
            ? (guestParsedData?.education as unknown[]) || []
            : application.candidate?.education || [],
          addedBy: application.candidate?.addedBy || null,
        },
        guestApplicant: application.guestApplicant,
        attachments: application.attachments,
        documents: application.documents,
        aiMatchScore: application.aiMatchScore
          ? { ...application.aiMatchScore, percentile }
          : null,
        interviews: application.interviews,
        notes: application.notes,
        emailLogs: application.emailLogs,
        linkedApplications: linkedApplications.map((app) => ({
          id: app.id,
          jobId: app.job.id,
          jobTitle: app.job.title,
          department: app.job.department,
          location: app.job.location,
          jobStatus: app.job.status,
          applicationStatus: app.status,
          appliedAt: app.createdAt,
        })),
        activities,
      },
    });
  } catch (error) {
    console.error("Error fetching application:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch application" },
      { status: 500 }
    );
  }
}

// PATCH /api/applications/[id] - Update application status
export async function PATCH(
  request: Request,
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
    const { status, rejectedAtStage } = body;

    if (!status) {
      return NextResponse.json(
        { success: false, error: "Status is required" },
        { status: 400 }
      );
    }

    // Validate status
    const validStatuses: ApplicationStatus[] = [
      "NEW",
      "SCREENING",
      "INTERVIEW",
      "OFFER",
      "HIRED",
      "REJECTED",
      "WITHDRAWN",
    ];
    if (!validStatuses.includes(status as ApplicationStatus)) {
      return NextResponse.json(
        { success: false, error: "Invalid status" },
        { status: 400 }
      );
    }
    const nextStatus = status as ApplicationStatus;

    // Verify company isolation - user can only update applications for their company's jobs
    const application = await prisma.application.findUnique({
      where: { id },
      select: { job: { select: { companyId: true } } },
    });

    if (!application) {
      return NextResponse.json(
        { success: false, error: "Application not found" },
        { status: 404 }
      );
    }

    if (application.job.companyId !== user.companyId) {
      return NextResponse.json(
        { success: false, error: "Application not found" },
        { status: 404 }
      );
    }

    // Build update data - include rejection fields when status is REJECTED
    interface ApplicationUpdateData {
      status: ApplicationStatus;
      rejectedAt?: Date;
      rejectedAtStage?: string;
    }
    const updateData: ApplicationUpdateData = { status: nextStatus };
    if (nextStatus === "REJECTED") {
      updateData.rejectedAt = new Date();
      if (rejectedAtStage) {
        updateData.rejectedAtStage = rejectedAtStage;
      }
    }

    // Update application
    const updatedApplication = await prisma.application.update({
      where: { id },
      data: updateData,
    });

    // Create activity record for status change
    await prisma.activity.create({
      data: {
        applicationId: id,
        action: `STATUS_CHANGED_TO_${status}`,
        entityType: "APPLICATION",
        entityId: id,
        metadata: {
          newStatus: nextStatus,
        },
      },
    });

    return NextResponse.json({
      success: true,
      data: updatedApplication,
    });
  } catch (error) {
    console.error("Error updating application:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update application" },
      { status: 500 }
    );
  }
}
