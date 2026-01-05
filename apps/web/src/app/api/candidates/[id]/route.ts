import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { cacheAside, cacheDelete, CACHE_KEYS, CACHE_TTL } from "@/lib/redis";

interface TimelineEvent {
  id: string;
  type: string;
  title: string;
  description: string;
  timestamp: string;
  icon: string;
  iconBg: string;
  iconColor: string;
  user?: {
    id: string;
    fullName: string;
    avatarUrl: string | null;
  };
  metadata?: Record<string, unknown>;
}

// Helper function to generate timeline events
async function generateTimeline(candidateId: string): Promise<TimelineEvent[]> {
  const timelineEvents: TimelineEvent[] = [];

  // Get candidate with creation date and addedBy
  const candidate = await prisma.candidate.findUnique({
    where: { id: candidateId },
    select: {
      id: true,
      fullName: true,
      createdAt: true,
      source: true,
      addedBy: {
        select: { id: true, fullName: true, avatarUrl: true },
      },
    },
  });

  if (!candidate) return [];

  // 1. Candidate created event
  timelineEvents.push({
    id: `created-${candidate.id}`,
    type: "CANDIDATE_CREATED",
    title: "Candidate Added",
    description: candidate.addedBy
      ? `Added by ${candidate.addedBy.fullName} via ${candidate.source || "Direct Add"}`
      : `Added via ${candidate.source || "Direct Add"}`,
    timestamp: candidate.createdAt.toISOString(),
    icon: "UserPlus",
    iconBg: "bg-[#DBEAFE]",
    iconColor: "text-[#2563EB]",
    user: candidate.addedBy || undefined,
  });

  // 2. Get all applications for this candidate
  const applications = await prisma.application.findMany({
    where: { candidateId },
    include: {
      job: {
        select: { id: true, title: true, department: true },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  for (const app of applications) {
    timelineEvents.push({
      id: `application-${app.id}`,
      type: "APPLICATION_SUBMITTED",
      title: "Applied for Position",
      description: `Applied for ${app.job.title}${app.job.department ? ` (${app.job.department})` : ""}`,
      timestamp: app.createdAt.toISOString(),
      icon: "Briefcase",
      iconBg: "bg-[#D1FAE5]",
      iconColor: "text-[#059669]",
      metadata: { jobId: app.job.id, applicationId: app.id },
    });
  }

  // 3. Get all interviews for this candidate's applications
  const interviews = await prisma.interview.findMany({
    where: {
      application: { candidateId },
    },
    include: {
      application: {
        include: {
          job: { select: { id: true, title: true } },
        },
      },
      interviewer: {
        select: { id: true, fullName: true, avatarUrl: true },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  for (const interview of interviews) {
    const isCompleted = interview.status === "COMPLETED";
    const isCancelled = interview.status === "CANCELLED";

    timelineEvents.push({
      id: `interview-${interview.id}`,
      type: isCompleted
        ? "INTERVIEW_COMPLETED"
        : isCancelled
          ? "INTERVIEW_CANCELLED"
          : "INTERVIEW_SCHEDULED",
      title: isCompleted
        ? "Interview Completed"
        : isCancelled
          ? "Interview Cancelled"
          : "Interview Scheduled",
      description: `${interview.type.replace(/_/g, " ")} for ${interview.application.job.title}${interview.interviewer ? ` with ${interview.interviewer.fullName}` : ""}`,
      timestamp: interview.createdAt.toISOString(),
      icon: "Calendar",
      iconBg: isCompleted
        ? "bg-[#D1FAE5]"
        : isCancelled
          ? "bg-[#FEE2E2]"
          : "bg-[#FEF3C7]",
      iconColor: isCompleted
        ? "text-[#059669]"
        : isCancelled
          ? "text-[#DC2626]"
          : "text-[#D97706]",
      user: interview.interviewer || undefined,
      metadata: {
        interviewId: interview.id,
        jobId: interview.application.job.id,
        scheduledAt: interview.scheduledAt?.toISOString(),
      },
    });
  }

  // 4. Get all notes for this candidate's applications
  const notes = await prisma.note.findMany({
    where: {
      application: { candidateId },
    },
    include: {
      application: {
        include: {
          job: { select: { id: true, title: true } },
        },
      },
      user: {
        select: { id: true, fullName: true, avatarUrl: true },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  for (const note of notes) {
    timelineEvents.push({
      id: `note-${note.id}`,
      type: "NOTE_ADDED",
      title: "Note Added",
      description: `Added a note on ${note.application.job.title} application`,
      timestamp: note.createdAt.toISOString(),
      icon: "MessageSquare",
      iconBg: "bg-[#E5E7EB]",
      iconColor: "text-[#4B5563]",
      user: note.user,
      metadata: {
        noteId: note.id,
        jobId: note.application.job.id,
        preview: note.content.substring(0, 100),
      },
    });
  }

  // 5. Get activities from the Activity table for this candidate
  const activities = await prisma.activity.findMany({
    where: {
      OR: [
        { entityType: "CANDIDATE", entityId: candidateId },
        {
          entityType: "APPLICATION",
          application: { candidateId },
        },
      ],
    },
    include: {
      user: {
        select: { id: true, fullName: true, avatarUrl: true },
      },
      application: {
        include: {
          job: { select: { id: true, title: true } },
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  for (const activity of activities) {
    const actionMap: Record<
      string,
      { title: string; icon: string; iconBg: string; iconColor: string }
    > = {
      STATUS_CHANGED: {
        title: "Stage Updated",
        icon: "ArrowRight",
        iconBg: "bg-[#EDE9FE]",
        iconColor: "text-[#7C3AED]",
      },
      STAGE_CHANGED: {
        title: "Stage Updated",
        icon: "ArrowRight",
        iconBg: "bg-[#EDE9FE]",
        iconColor: "text-[#7C3AED]",
      },
      REJECTED: {
        title: "Application Rejected",
        icon: "XCircle",
        iconBg: "bg-[#FEE2E2]",
        iconColor: "text-[#DC2626]",
      },
      HIRED: {
        title: "Candidate Hired",
        icon: "CheckCircle",
        iconBg: "bg-[#D1FAE5]",
        iconColor: "text-[#059669]",
      },
      OFFER_SENT: {
        title: "Offer Sent",
        icon: "Send",
        iconBg: "bg-[#DBEAFE]",
        iconColor: "text-[#2563EB]",
      },
      OFFER_ACCEPTED: {
        title: "Offer Accepted",
        icon: "CheckCircle",
        iconBg: "bg-[#D1FAE5]",
        iconColor: "text-[#059669]",
      },
      OFFER_DECLINED: {
        title: "Offer Declined",
        icon: "XCircle",
        iconBg: "bg-[#FEE2E2]",
        iconColor: "text-[#DC2626]",
      },
    };

    const mapped = actionMap[activity.action] || {
      title: activity.action.replace(/_/g, " "),
      icon: "Activity",
      iconBg: "bg-[#E5E7EB]",
      iconColor: "text-[#4B5563]",
    };

    let description = activity.action.replace(/_/g, " ").toLowerCase();
    if (activity.application?.job) {
      description = `${mapped.title} for ${activity.application.job.title}`;
    }
    if (activity.metadata && typeof activity.metadata === "object") {
      const meta = activity.metadata as Record<string, unknown>;
      if (meta.fromStage && meta.toStage) {
        description = `Stage changed from ${meta.fromStage} to ${meta.toStage}`;
        if (activity.application?.job) {
          description += ` for ${activity.application.job.title}`;
        }
      }
    }

    timelineEvents.push({
      id: `activity-${activity.id}`,
      type: activity.action,
      title: mapped.title,
      description,
      timestamp: activity.createdAt.toISOString(),
      icon: mapped.icon,
      iconBg: mapped.iconBg,
      iconColor: mapped.iconColor,
      user: activity.user || undefined,
      metadata: activity.metadata as Record<string, unknown>,
    });
  }

  // Sort all events by timestamp (newest first)
  timelineEvents.sort(
    (a, b) =>
      new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );

  return timelineEvents;
}

// GET /api/candidates/[id] - Get candidate details
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    // Use short-term cache for candidate details (30 seconds)
    const candidateData = await cacheAside(
      CACHE_KEYS.candidate(id),
      async () => {
        const candidate = await prisma.candidate.findUnique({
          where: { id },
          include: {
            applications: {
              include: {
                job: true,
                interviews: true,
                notes: {
                  include: {
                    user: {
                      select: { id: true, fullName: true, avatarUrl: true },
                    },
                  },
                },
                addedBy: {
                  select: { id: true, fullName: true, avatarUrl: true },
                },
              },
            },
            experience: {
              orderBy: { startDate: "desc" },
            },
            education: {
              orderBy: { startDate: "desc" },
            },
            addedBy: {
              select: { id: true, fullName: true, role: true },
            },
          },
        });

        if (!candidate) {
          return null;
        }

        // Get all related data in parallel
        const [tags, communities, attachments, assessments, timeline] = await Promise.all([
          prisma.candidateTag.findMany({
            where: { candidateId: id },
            include: { tag: true },
          }),
          prisma.communityMember.findMany({
            where: { candidateId: id },
            include: { community: true },
          }),
          prisma.attachment.findMany({
            where: { candidateId: id },
            orderBy: { createdAt: "desc" },
          }),
          prisma.candidateAssessment.findMany({
            where: { candidateId: id },
            include: { assessment: true },
          }),
          generateTimeline(id),
        ]);

        return {
          ...candidate,
          tags: tags.map((t) => t.tag),
          communities: communities.map((c) => c.community),
          attachments,
          assessments,
          timeline,
        };
      },
      CACHE_TTL.TINY // 30 seconds
    );

    if (!candidateData) {
      return NextResponse.json(
        { success: false, error: "Candidate not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: candidateData,
    });
  } catch (error) {
    console.error("Error fetching candidate:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch candidate" },
      { status: 500 }
    );
  }
}

// PATCH /api/candidates/[id] - Update candidate
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();

    const candidate = await prisma.candidate.update({
      where: { id },
      data: {
        ...(body.email && { email: body.email }),
        ...(body.fullName && { fullName: body.fullName }),
        ...(body.phone !== undefined && { phone: body.phone }),
        ...(body.location !== undefined && { location: body.location }),
        ...(body.resumeUrl !== undefined && { resumeUrl: body.resumeUrl }),
        ...(body.linkedinUrl !== undefined && { linkedinUrl: body.linkedinUrl }),
        ...(body.portfolioUrl !== undefined && { portfolioUrl: body.portfolioUrl }),
        ...(body.skills && { skills: body.skills }),
        ...(body.experienceYears !== undefined && { experienceYears: body.experienceYears }),
        ...(body.currentTitle !== undefined && { currentTitle: body.currentTitle }),
        ...(body.currentCompany !== undefined && { currentCompany: body.currentCompany }),
      },
    });

    // Invalidate candidate cache
    cacheDelete(CACHE_KEYS.candidate(id)).catch(() => {});

    return NextResponse.json({ success: true, data: candidate });
  } catch (error) {
    console.error("Error updating candidate:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update candidate" },
      { status: 500 }
    );
  }
}

// DELETE /api/candidates/[id] - Delete candidate
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    // Check if candidate is linked to an employee
    const employee = await prisma.employee.findFirst({
      where: { candidateId: id },
    });

    if (employee) {
      return NextResponse.json(
        {
          success: false,
          error: "Cannot delete candidate. This candidate has been hired and has an associated employee record.",
        },
        { status: 400 }
      );
    }

    // Get companyId before deleting
    const candidateToDelete = await prisma.candidate.findUnique({
      where: { id },
      select: { companyId: true },
    });

    await prisma.candidate.delete({
      where: { id },
    });

    // Invalidate caches
    if (candidateToDelete) {
      cacheDelete(
        CACHE_KEYS.candidate(id),
        CACHE_KEYS.candidates(candidateToDelete.companyId)
      ).catch(() => {});
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting candidate:", error);
    return NextResponse.json(
      { success: false, error: "Failed to delete candidate" },
      { status: 500 }
    );
  }
}
