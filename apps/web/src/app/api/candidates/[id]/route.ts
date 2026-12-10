import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { cacheAside, cacheDelete, CACHE_KEYS, CACHE_TTL, invalidateCandidateLists } from "@/lib/redis";
import { getCurrentUser } from "@/lib/auth";
import { normalizeLinkedInUrl } from "@/lib/linkedin";
import { callingCodeFor, DEFAULT_CALLING_CODE, isInternationalPhone, phoneHint } from "@/lib/phone";

/** http(s) links only, so a stored link can never run script when clicked */
const WEB_LINK = /^https?:\/\/\S+$/i;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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
async function generateTimeline(candidateId: string, companyId: string): Promise<TimelineEvent[]> {
  const timelineEvents: TimelineEvent[] = [];

  // Get candidate with creation date and addedBy
  const candidate = await prisma.candidate.findFirst({
    where: { id: candidateId, companyId },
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
    iconBg: "bg-blue-100",
    iconColor: "text-blue-600",
    user: candidate.addedBy || undefined,
  });

  // 2. Get all applications for this candidate
  const applications = await prisma.application.findMany({
    where: {
      candidateId,
      candidate: { companyId },
    },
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
      iconBg: "bg-emerald-100",
      iconColor: "text-emerald-600",
      metadata: { jobId: app.job.id, applicationId: app.id },
    });
  }

  // 3. Get all interviews for this candidate's applications
  const interviews = await prisma.interview.findMany({
    where: {
      application: {
        candidateId,
        candidate: { companyId },
      },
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
      application: {
        candidateId,
        candidate: { companyId },
      },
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
      AND: [
        {
          OR: [
            { entityType: "CANDIDATE", entityId: candidateId },
            {
              entityType: "APPLICATION",
              application: { candidateId },
            },
          ],
        },
        {
          OR: [
            { application: { job: { companyId } } },
            { user: { companyId } },
          ],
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
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { id } = await params;

    // Use short-term cache for candidate details (30 seconds)
    const candidateData = await cacheAside(
      `${CACHE_KEYS.candidate(id)}:${user.companyId}`,
      async () => {
        const candidate = await prisma.candidate.findFirst({
          where: { id, companyId: user.companyId },
          include: {
            applications: {
              include: {
                job: true,
                // Scorecards are left out: they are blind per user and come from
                // /api/applications/[id]/feedback instead.
                interviews: {
                  select: {
                    id: true,
                    applicationId: true,
                    interviewerId: true,
                    type: true,
                    status: true,
                    scheduledAt: true,
                    durationMinutes: true,
                    meetingUrl: true,
                    location: true,
                    notes: true,
                    createdAt: true,
                    updatedAt: true,
                  },
                },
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
            certifications: {
              orderBy: { issueDate: "desc" },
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
        const [tags, communities, attachments, timeline] = await Promise.all([
          prisma.candidateTag.findMany({
            where: { candidateId: id },
            include: { tag: true },
          }),
          prisma.communityMember.findMany({
            where: {
              candidateId: id,
              community: { companyId: user.companyId },
            },
            include: { community: true },
          }),
          prisma.attachment.findMany({
            where: {
              candidateId: id,
              candidate: { companyId: user.companyId },
            },
            orderBy: { createdAt: "desc" },
          }),
          generateTimeline(id, user.companyId),
        ]);

        return {
          ...candidate,
          tags: tags.map((t) => t.tag),
          communities: communities.map((c) => c.community),
          attachments,
          timeline,
        };
      },
      CACHE_TTL.MEDIUM // 5 minutes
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
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { id } = await params;
    const body = await request.json();

    const candidateToUpdate = await prisma.candidate.findFirst({
      where: { id, companyId: user.companyId },
      select: { id: true, companyId: true },
    });

    if (!candidateToUpdate) {
      return NextResponse.json(
        { success: false, error: "Candidate not found" },
        { status: 404 }
      );
    }

    // Same rules as Add candidate: a full international number, and LinkedIn
    // always stored as https://www.linkedin.com/in/<name>
    if (typeof body.phone === "string" && body.phone.trim() && !isInternationalPhone(body.phone.trim())) {
      return NextResponse.json(
        { success: false, error: phoneHint(callingCodeFor(body.phone.trim())?.code ?? DEFAULT_CALLING_CODE) },
        { status: 400 }
      );
    }
    if (typeof body.linkedinUrl === "string") {
      if (body.linkedinUrl.trim()) {
        const normalized = normalizeLinkedInUrl(body.linkedinUrl);
        if (!normalized) {
          return NextResponse.json(
            { success: false, error: "Enter their LinkedIn profile name, like omar-haddad." },
            { status: 400 }
          );
        }
        body.linkedinUrl = normalized;
      } else {
        body.linkedinUrl = null;
      }
    }

    // Links are shown as clickable links to the whole team, so only plain web links are kept
    for (const key of ["resumeUrl", "portfolioUrl"] as const) {
      const value: unknown = body[key];
      if (value === undefined || value === null || value === "") continue;
      if (typeof value !== "string" || !WEB_LINK.test(value.trim())) {
        return NextResponse.json(
          { success: false, error: "Links must start with https://" },
          { status: 400 }
        );
      }
      body[key] = value.trim();
    }
    if (body.email !== undefined && (typeof body.email !== "string" || !EMAIL_PATTERN.test(body.email.trim()))) {
      return NextResponse.json({ success: false, error: "Enter a valid email address" }, { status: 400 });
    }
    if (typeof body.email === "string") body.email = body.email.trim().toLowerCase();

    // Use transaction for atomic updates including experience and education
    const result = await prisma.$transaction(async (tx) => {
      // Update basic candidate info
      const candidate = await tx.candidate.update({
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

      // Update experience if provided
      if (body.experience !== undefined) {
        // Delete existing experiences
        await tx.candidateExperience.deleteMany({
          where: { candidateId: id },
        });

        // Create new experiences
        if (body.experience.length > 0) {
          await tx.candidateExperience.createMany({
            data: body.experience.map((exp: {
              title: string;
              company: string;
              location?: string;
              startDate?: string;
              endDate?: string;
              isCurrent?: boolean;
              description?: string;
              achievements?: string[];
              skills?: string[];
            }) => ({
              candidateId: id,
              title: exp.title,
              company: exp.company,
              location: exp.location || null,
              startDate: exp.startDate ? new Date(exp.startDate) : null,
              endDate: exp.endDate ? new Date(exp.endDate) : null,
              isCurrent: exp.isCurrent || false,
              description: exp.description || null,
              achievements: exp.achievements || [],
              skills: exp.skills || [],
            })),
          });
        }
      }

      // Update education if provided
      if (body.education !== undefined) {
        // Delete existing education
        await tx.candidateEducation.deleteMany({
          where: { candidateId: id },
        });

        // Create new education entries
        if (body.education.length > 0) {
          await tx.candidateEducation.createMany({
            data: body.education.map((edu: {
              institution: string;
              degree?: string;
              field?: string;
              startDate?: string;
              endDate?: string;
              grade?: string;
              achievements?: string[];
            }) => ({
              candidateId: id,
              institution: edu.institution,
              degree: edu.degree || null,
              field: edu.field || null,
              startDate: edu.startDate ? new Date(edu.startDate) : null,
              endDate: edu.endDate ? new Date(edu.endDate) : null,
              grade: edu.grade || null,
              achievements: edu.achievements || [],
            })),
          });
        }
      }

      return candidate;
    });

    // Invalidate candidate cache
    cacheDelete(
      CACHE_KEYS.candidate(id),
      `${CACHE_KEYS.candidate(id)}:${user.companyId}`
    ).catch(() => {});
    invalidateCandidateLists(user.companyId).catch(() => {});

    return NextResponse.json({ success: true, data: result });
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
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { id } = await params;

    const candidateToDelete = await prisma.candidate.findFirst({
      where: { id, companyId: user.companyId },
      select: { companyId: true },
    });

    if (!candidateToDelete) {
      return NextResponse.json(
        { success: false, error: "Candidate not found" },
        { status: 404 }
      );
    }

    // Check if candidate is linked to an employee
    const employee = await prisma.employee.findFirst({
      where: { candidateId: id, companyId: user.companyId },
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

    await prisma.candidate.delete({
      where: { id },
    });

    // Invalidate caches
    if (candidateToDelete) {
      cacheDelete(CACHE_KEYS.candidate(id)).catch(() => {});
      invalidateCandidateLists(candidateToDelete.companyId).catch(() => {});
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
