import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

// Common include for application queries
const applicationInclude = {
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
    },
  },
  candidate: {
    include: {
      experience: {
        orderBy: { startDate: "desc" as const },
      },
      education: {
        orderBy: { startDate: "desc" as const },
      },
      certifications: {
        orderBy: { issueDate: "desc" as const },
      },
      addedBy: {
        select: { id: true, fullName: true, role: true },
      },
      // Include linked CandidateAccount to get resumeStoragePath for portal candidates
      account: {
        select: { resumeStoragePath: true },
      },
    },
    // Note: We need resumeStoragePath for CV viewing (OneDrive file ID)
    // This is included automatically by Prisma include
  },
  guestApplicant: true,
  documents: {
    orderBy: { createdAt: "desc" as const },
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
  interviews: {
    include: {
      interviewer: {
        select: { id: true, fullName: true, avatarUrl: true },
      },
    },
    orderBy: { scheduledAt: "desc" as const },
  },
  notes: {
    include: {
      user: {
        select: { id: true, fullName: true, avatarUrl: true },
      },
    },
    orderBy: { createdAt: "desc" as const },
  },
  attachments: {
    orderBy: { createdAt: "desc" as const },
    select: {
      id: true,
      displayName: true,
      fileName: true,
      fileType: true,
      fileSize: true,
      fileUrl: true,
      storagePath: true, // OneDrive file ID for proxy access
      createdAt: true,
    },
  },
  messages: {
    include: {
      sender: {
        select: { id: true, fullName: true, avatarUrl: true },
      },
    },
    orderBy: { createdAt: "desc" as const },
  },
};

// GET /api/jobs/[id]/applicants/[candidateId] - Get application for a specific job and candidate/guest
// The candidateId parameter can be: candidateId, guestApplicantId, or applicationId
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string; candidateId: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }
    const { id: jobId, candidateId: lookupId } = await params;
    // Only applications for this company's jobs are visible.
    const companyJob = { companyId: user.companyId };

    // Try to find the application using different lookup strategies
    // Optimized order: try applicationId first (most common from dashboard links),
    // then candidateId, then guestApplicantId

    // 1. First try by applicationId directly (fastest for dashboard links)
    let application = await prisma.application.findFirst({
      where: {
        id: lookupId,
        jobId,
        job: companyJob,
      },
      include: applicationInclude,
    });

    // 2. If not found, try by candidateId
    if (!application) {
      application = await prisma.application.findFirst({
        where: {
          jobId,
          candidateId: lookupId,
          job: companyJob,
        },
        include: applicationInclude,
      });
    }

    // 3. If still not found, try by guestApplicantId
    if (!application) {
      application = await prisma.application.findFirst({
        where: {
          jobId,
          guestApplicantId: lookupId,
          job: companyJob,
        },
        include: applicationInclude,
      });
    }

    if (!application) {
      return NextResponse.json(
        { success: false, error: "Application not found" },
        { status: 404 }
      );
    }

    // Determine if this is a guest application (needed for linked apps query)
    const isGuest = !!application.guestApplicantId && !application.candidateId;
    const guestParsedData = application.guestApplicant?.parsedData as Record<string, unknown> | null;

    // Get CV document for resume URL
    const cvDocument = application.documents?.find(
      (doc) => doc.documentType === "CV"
    );

    // Build linked applications query based on candidate type
    const linkedAppsQuery = application.candidateId
      ? prisma.application.findMany({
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
        ? prisma.application.findMany({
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
        : Promise.resolve([]);

    // Run all additional queries in parallel for better performance
    const [emailLogs, rawActivities, linkedApplications] = await Promise.all([
      // Fetch EmailLog entries for this specific application
      prisma.emailLog.findMany({
        where: {
          applicationId: application.id,
        },
        include: {
          sentBy: {
            select: { id: true, fullName: true, avatarUrl: true },
          },
        },
        orderBy: { sentAt: "desc" },
      }),
      // Get ALL activities for this application
      prisma.activity.findMany({
        where: { applicationId: application.id },
        include: {
          user: {
            select: { id: true, fullName: true, avatarUrl: true },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      // Get linked applications
      linkedAppsQuery,
    ]);

    // Transform activities to match frontend expectations
    const activities = rawActivities.map((activity) => ({
      id: activity.id,
      type: activity.action,
      description: `${activity.action.replace(/_/g, " ")}`,
      timestamp: activity.createdAt.toISOString(),
      user: activity.user?.fullName,
    }));

    // Build normalized candidate data for frontend
    // This ensures consistent data structure whether it's a guest or registered candidate
    const candidateData = isGuest
      ? {
          id: application.guestApplicant?.id || "",
          fullName: application.guestApplicant?.fullName || "",
          email: application.guestApplicant?.email || "",
          phone: application.guestApplicant?.phone || null,
          location: application.guestApplicant?.location || null,
          avatarUrl: null,
          resumeUrl: cvDocument ? `/api/files/${cvDocument.id}?view=true` : application.guestApplicant?.cvFileUrl || null,
          resumeFileName: cvDocument?.fileName || application.guestApplicant?.cvFileName || null,
          resumeDocumentId: cvDocument?.id || null,
          linkedinUrl: application.guestApplicant?.linkedinUrl || null,
          portfolioUrl: application.guestApplicant?.portfolioUrl || null,
          currentTitle: (guestParsedData?.currentTitle as string) || null,
          currentCompany: (guestParsedData?.currentCompany as string) || null,
          experienceYears: (guestParsedData?.experienceYears as number) || null,
          skills: (guestParsedData?.skills as string[]) || [],
          summary: (guestParsedData?.summary as string) || application.guestApplicant?.additionalNote || null,
          experience: (guestParsedData?.experience as unknown[]) || [],
          education: (guestParsedData?.education as unknown[]) || [],
          certifications: (guestParsedData?.certifications as unknown[]) || [],
          addedBy: null,
        }
      : {
          id: application.candidate?.id || "",
          fullName: application.candidate?.fullName || "",
          email: application.candidate?.email || "",
          phone: application.candidate?.phone || null,
          location: application.candidate?.location || null,
          avatarUrl: null, // Candidate model doesn't have avatarUrl
          // Show the CV this application was sent with. Older records without
          // one fall back to the candidate's latest CV.
          resumeUrl: cvDocument
            ? `/api/files/${cvDocument.id}?view=true`
            : application.resumeUrl || application.candidate?.resumeUrl || null,
          resumeFileName: cvDocument?.fileName || application.resumeFileName || application.candidate?.resumeFileName || null,
          resumeDocumentId: cvDocument?.id || application.candidate?.resumeStoragePath || application.candidate?.account?.resumeStoragePath || null,
          linkedinUrl: application.candidate?.linkedinUrl || null,
          portfolioUrl: application.candidate?.portfolioUrl || null,
          currentTitle: application.candidate?.currentTitle || null,
          currentCompany: application.candidate?.currentCompany || null,
          experienceYears: application.candidate?.experienceYears || null,
          skills: application.candidate?.skills || [],
          summary: application.candidate?.summary || null,
          experience: application.candidate?.experience || [],
          education: application.candidate?.education || [],
          certifications: application.candidate?.certifications || [],
          addedBy: application.candidate?.addedBy || null,
        };

    return NextResponse.json({
      success: true,
      data: {
        id: application.id,
        status: application.status,
        source: application.source,
        appliedAt: application.createdAt,
        createdAt: application.createdAt,
        updatedAt: application.updatedAt,
        rejectedAt: application.rejectedAt,
        rejectedAtStage: application.rejectedAtStage,
        rejectedReason: application.rejectedReason,
        rejectionEmailSentAt: application.rejectionEmailSentAt,
        withdrawnAt: application.withdrawnAt,
        withdrawnAtStage: application.withdrawnAtStage,
        withdrawnReason: application.withdrawnReason,
        coverLetter: application.coverLetter,
        isGuest,
        isRegistered: !isGuest && !!application.candidate?.accountId,
        job: application.job,
        candidate: candidateData,
        guestApplicant: application.guestApplicant,
        attachments: application.attachments,
        documents: application.documents,
        interviews: application.interviews,
        notes: application.notes,
        messages: application.messages,
        activities,
        emailLogs: emailLogs.map((log) => ({
          id: log.id,
          subject: log.subject,
          recipientEmail: log.recipientEmail,
          senderEmail: log.senderEmail,
          templateType: log.templateType,
          hasAttachment: log.hasAttachment,
          attachmentName: log.attachmentName,
          sentAt: log.sentAt,
          sentBy: log.sentBy,
        })),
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
      },
    });
  } catch (error) {
    console.error("Error fetching application:", error);
    const message = error instanceof Error ? error.message : "Failed to fetch application";
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 }
    );
  }
}
