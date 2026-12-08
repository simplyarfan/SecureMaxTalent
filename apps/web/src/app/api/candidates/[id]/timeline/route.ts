import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { formatSource } from "@/lib/source-label";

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

// GET /api/candidates/[id]/timeline - Get candidate timeline events
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const { id: candidateId } = await params;

    // Get candidate with creation date and addedBy (own company only)
    const candidate = await prisma.candidate.findFirst({
      where: { id: candidateId, companyId: user.companyId },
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

    if (!candidate) {
      return NextResponse.json(
        { success: false, error: "Candidate not found" },
        { status: 404 }
      );
    }

    const timelineEvents: TimelineEvent[] = [];

    // 1. Candidate created event
    timelineEvents.push({
      id: `created-${candidate.id}`,
      type: "CANDIDATE_CREATED",
      title: "Candidate Added",
      description: candidate.addedBy
        ? `Added by ${candidate.addedBy.fullName}`
        : `Source: ${formatSource(candidate.source)}`,
      timestamp: candidate.createdAt.toISOString(),
      icon: "UserPlus",
      iconBg: "bg-blue-100",
      iconColor: "text-blue-600",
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
      // Application created
      timelineEvents.push({
        id: `application-${app.id}`,
        type: "APPLICATION_SUBMITTED",
        title: "Applied for Position",
        description: `Applied for ${app.job.title}${app.job.department ? ` (${app.job.department})` : ""}`,
        timestamp: app.createdAt.toISOString(),
        icon: "Briefcase",
        iconBg: "bg-emerald-100",
        iconColor: "text-emerald-600",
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
          ? "bg-emerald-100"
          : isCancelled
            ? "bg-primary-100"
            : "bg-amber-100",
        iconColor: isCompleted
          ? "text-emerald-600"
          : isCancelled
            ? "text-primary-600"
            : "text-amber-600",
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
        iconBg: "bg-gray-200",
        iconColor: "text-gray-600",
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
      // Map activity actions to timeline event types
      const actionMap: Record<
        string,
        { title: string; icon: string; iconBg: string; iconColor: string }
      > = {
        STATUS_CHANGED: {
          title: "Stage Updated",
          icon: "ArrowRight",
          iconBg: "bg-violet-100",
          iconColor: "text-violet-600",
        },
        STAGE_CHANGED: {
          title: "Stage Updated",
          icon: "ArrowRight",
          iconBg: "bg-violet-100",
          iconColor: "text-violet-600",
        },
        REJECTED: {
          title: "Application Rejected",
          icon: "XCircle",
          iconBg: "bg-primary-100",
          iconColor: "text-primary-600",
        },
        HIRED: {
          title: "Candidate Hired",
          icon: "CheckCircle",
          iconBg: "bg-emerald-100",
          iconColor: "text-emerald-600",
        },
        OFFER_SENT: {
          title: "Offer Sent",
          icon: "Send",
          iconBg: "bg-blue-100",
          iconColor: "text-blue-600",
        },
        OFFER_ACCEPTED: {
          title: "Offer Accepted",
          icon: "CheckCircle",
          iconBg: "bg-emerald-100",
          iconColor: "text-emerald-600",
        },
        OFFER_DECLINED: {
          title: "Offer Declined",
          icon: "XCircle",
          iconBg: "bg-primary-100",
          iconColor: "text-primary-600",
        },
      };

      const mapped = actionMap[activity.action] || {
        title: activity.action.replace(/_/g, " "),
        icon: "Activity",
        iconBg: "bg-gray-200",
        iconColor: "text-gray-600",
      };

      // Build description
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

    return NextResponse.json({ success: true, data: timelineEvents });
  } catch (error) {
    console.error("Error fetching candidate timeline:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch timeline" },
      { status: 500 }
    );
  }
}
