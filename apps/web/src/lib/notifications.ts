import prisma from "@/lib/db";
import { NotificationType, Prisma } from "@prisma/client";

// Candidate portal notification types - mapped to Prisma NotificationType enum
export type CandidateNotificationType =
  | "APPLICATION_SUBMITTED"      // For new applications
  | "APPLICATION_STATUS_UPDATE"  // For reviewing/shortlisted status changes
  | "INTERVIEW_INVITATION"       // For interview scheduled
  | "INTERVIEW_COMPLETED"        // For interview completed
  | "OFFER_RECEIVED"            // For offer extended
  | "APPLICATION_REJECTED"       // For rejection
  | "ONBOARDING_STARTED"        // For onboarding
  | "DOCUMENT_REQUESTED"        // For document requests
  | "SYSTEM";                   // For general notifications

interface CreateCandidateNotificationParams {
  candidateId: string;
  type: CandidateNotificationType;
  title: string;
  message: string;
  actionUrl?: string;
  metadata?: Record<string, unknown>;
}

// ==========================================
// Dashboard User Notifications (NEW)
// ==========================================

interface CreateUserNotificationParams {
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  actionUrl?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Create a notification for a dashboard user
 */
export async function createNotification(params: CreateUserNotificationParams) {
  try {
    return await prisma.notification.create({
      data: {
        userId: params.userId,
        type: params.type,
        title: params.title,
        message: params.message,
        actionUrl: params.actionUrl,
        metadata: (params.metadata || {}) as Prisma.InputJsonValue,
      },
    });
  } catch (error) {
    console.error("Error creating notification:", error);
    return null;
  }
}

/**
 * Create notifications for multiple users
 */
export async function createNotificationsForUsers(
  userIds: string[],
  params: Omit<CreateUserNotificationParams, "userId">
) {
  if (userIds.length === 0) return null;

  try {
    return await prisma.notification.createMany({
      data: userIds.map((userId) => ({
        userId,
        type: params.type,
        title: params.title,
        message: params.message,
        actionUrl: params.actionUrl,
        metadata: (params.metadata || {}) as Prisma.InputJsonValue,
      })),
    });
  } catch (error) {
    console.error("Error creating notifications:", error);
    return null;
  }
}

// ==========================================
// Application Notifications (Dashboard Users)
// ==========================================

export async function notifyNewApplication({
  applicationId,
  candidateName,
  jobTitle,
  jobId,
  notifyUserIds,
}: {
  applicationId: string;
  candidateName: string;
  jobTitle: string;
  jobId: string;
  notifyUserIds: string[];
}) {
  return createNotificationsForUsers(notifyUserIds, {
    type: "APPLICATION_RECEIVED",
    title: "New Application",
    message: `${candidateName} applied for ${jobTitle}`,
    actionUrl: `/dashboard/jobs/${jobId}/applicants`,
    metadata: { applicationId, candidateName, jobTitle, jobId },
  });
}

export async function notifyStatusChanged({
  applicationId,
  candidateName,
  jobTitle,
  jobId,
  oldStatus,
  newStatus,
  notifyUserIds,
}: {
  applicationId: string;
  candidateName: string;
  jobTitle: string;
  jobId: string;
  oldStatus: string;
  newStatus: string;
  notifyUserIds: string[];
}) {
  return createNotificationsForUsers(notifyUserIds, {
    type: "STATUS_CHANGED",
    title: "Application Status Updated",
    message: `${candidateName}'s status changed from ${oldStatus} to ${newStatus}`,
    actionUrl: `/dashboard/jobs/${jobId}/applicants`,
    metadata: { applicationId, candidateName, jobTitle, jobId, oldStatus, newStatus },
  });
}

export async function notifyCandidateRejected({
  applicationId,
  candidateName,
  jobTitle,
  jobId,
  notifyUserIds,
}: {
  applicationId: string;
  candidateName: string;
  jobTitle: string;
  jobId: string;
  notifyUserIds: string[];
}) {
  return createNotificationsForUsers(notifyUserIds, {
    type: "CANDIDATE_REJECTED",
    title: "Candidate Rejected",
    message: `${candidateName} was rejected for ${jobTitle}`,
    actionUrl: `/dashboard/jobs/${jobId}/applicants`,
    metadata: { applicationId, candidateName, jobTitle, jobId },
  });
}

export async function notifyCandidateHired({
  applicationId,
  candidateName,
  jobTitle,
  jobId,
  notifyUserIds,
}: {
  applicationId: string;
  candidateName: string;
  jobTitle: string;
  jobId: string;
  notifyUserIds: string[];
}) {
  return createNotificationsForUsers(notifyUserIds, {
    type: "CANDIDATE_HIRED",
    title: "Candidate Hired",
    message: `${candidateName} was hired for ${jobTitle}`,
    actionUrl: `/dashboard/jobs/${jobId}/applicants`,
    metadata: { applicationId, candidateName, jobTitle, jobId },
  });
}

// ==========================================
// Interview Notifications (Dashboard Users)
// ==========================================

export async function notifyInterviewScheduled({
  interviewId,
  applicationId,
  candidateName,
  jobTitle,
  jobId,
  scheduledAt,
  interviewerName,
  notifyUserIds,
}: {
  interviewId: string;
  applicationId: string;
  candidateName: string;
  jobTitle: string;
  jobId: string;
  scheduledAt: Date;
  interviewerName: string;
  notifyUserIds: string[];
}) {
  const formattedDate = scheduledAt.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

  return createNotificationsForUsers(notifyUserIds, {
    type: "INTERVIEW_SCHEDULED",
    title: "Interview Scheduled",
    message: `Interview with ${candidateName} scheduled for ${formattedDate}`,
    actionUrl: `/dashboard/jobs/${jobId}/applicants`,
    metadata: { interviewId, applicationId, candidateName, jobTitle, jobId, scheduledAt: scheduledAt.toISOString(), interviewerName },
  });
}

export async function notifyInterviewReminder({
  interviewId,
  applicationId,
  candidateName,
  jobTitle,
  jobId,
  scheduledAt,
  notifyUserIds,
}: {
  interviewId: string;
  applicationId: string;
  candidateName: string;
  jobTitle: string;
  jobId: string;
  scheduledAt: Date;
  notifyUserIds: string[];
}) {
  const formattedTime = scheduledAt.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });

  return createNotificationsForUsers(notifyUserIds, {
    type: "INTERVIEW_REMINDER",
    title: "Interview Reminder",
    message: `Interview with ${candidateName} starts at ${formattedTime}`,
    actionUrl: `/dashboard/jobs/${jobId}/applicants`,
    metadata: { interviewId, applicationId, candidateName, jobTitle, jobId, scheduledAt: scheduledAt.toISOString() },
  });
}

export async function notifyInterviewCompleted({
  interviewId,
  applicationId,
  candidateName,
  jobTitle,
  jobId,
  interviewerName,
  rating,
  notifyUserIds,
}: {
  interviewId: string;
  applicationId: string;
  candidateName: string;
  jobTitle: string;
  jobId: string;
  interviewerName: string;
  rating?: number;
  notifyUserIds: string[];
}) {
  const ratingText = rating ? ` (Rating: ${rating}/5)` : "";
  return createNotificationsForUsers(notifyUserIds, {
    type: "INTERVIEW_COMPLETED",
    title: "Interview Completed",
    message: `${interviewerName} completed interview with ${candidateName}${ratingText}`,
    actionUrl: `/dashboard/jobs/${jobId}/applicants`,
    metadata: { interviewId, applicationId, candidateName, jobTitle, jobId, interviewerName, rating },
  });
}

export async function notifyInterviewCancelled({
  interviewId,
  applicationId,
  candidateName,
  jobTitle,
  jobId,
  scheduledAt,
  cancelledBy,
  notifyUserIds,
}: {
  interviewId: string;
  applicationId: string;
  candidateName: string;
  jobTitle: string;
  jobId: string;
  scheduledAt: Date;
  cancelledBy: string;
  notifyUserIds: string[];
}) {
  const formattedDate = scheduledAt.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });

  return createNotificationsForUsers(notifyUserIds, {
    type: "INTERVIEW_CANCELLED",
    title: "Interview Cancelled",
    message: `Interview with ${candidateName} on ${formattedDate} was cancelled by ${cancelledBy}`,
    actionUrl: `/dashboard/jobs/${jobId}/applicants`,
    metadata: { interviewId, applicationId, candidateName, jobTitle, jobId, scheduledAt: scheduledAt.toISOString(), cancelledBy },
  });
}

export async function notifyInterviewRescheduled({
  interviewId,
  applicationId,
  candidateName,
  jobTitle,
  jobId,
  oldScheduledAt,
  newScheduledAt,
  notifyUserIds,
}: {
  interviewId: string;
  applicationId: string;
  candidateName: string;
  jobTitle: string;
  jobId: string;
  oldScheduledAt: Date;
  newScheduledAt: Date;
  notifyUserIds: string[];
}) {
  const formattedNewDate = newScheduledAt.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

  return createNotificationsForUsers(notifyUserIds, {
    type: "INTERVIEW_RESCHEDULED",
    title: "Interview Rescheduled",
    message: `Interview with ${candidateName} rescheduled to ${formattedNewDate}`,
    actionUrl: `/dashboard/jobs/${jobId}/applicants`,
    metadata: {
      interviewId,
      applicationId,
      candidateName,
      jobTitle,
      jobId,
      oldScheduledAt: oldScheduledAt.toISOString(),
      newScheduledAt: newScheduledAt.toISOString()
    },
  });
}

// ==========================================
// Communication Notifications (Dashboard Users)
// ==========================================

export async function notifyEmailReceived({
  candidateId,
  candidateName,
  subject,
  applicationId,
  jobId,
  notifyUserIds,
}: {
  candidateId: string;
  candidateName: string;
  subject: string;
  applicationId?: string;
  jobId?: string;
  notifyUserIds: string[];
}) {
  return createNotificationsForUsers(notifyUserIds, {
    type: "EMAIL_RECEIVED",
    title: "Email Reply Received",
    message: `${candidateName} replied: "${subject.substring(0, 50)}${subject.length > 50 ? "..." : ""}"`,
    actionUrl: applicationId && jobId
      ? `/dashboard/jobs/${jobId}/applicants`
      : `/dashboard/candidates/${candidateId}`,
    metadata: { candidateId, candidateName, subject, applicationId, jobId },
  });
}

// ==========================================
// Task Notifications (Dashboard Users)
// ==========================================

export async function notifyTaskAssigned({
  taskId,
  taskTitle,
  assignedToId,
  assignedByName,
  dueDate,
  applicationId,
  candidateName,
}: {
  taskId: string;
  taskTitle: string;
  assignedToId: string;
  assignedByName: string;
  dueDate?: Date;
  applicationId?: string;
  candidateName?: string;
}) {
  const dueDateText = dueDate
    ? ` due ${dueDate.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`
    : "";
  const contextText = candidateName ? ` (${candidateName})` : "";

  return createNotification({
    userId: assignedToId,
    type: "TASK_ASSIGNED",
    title: "Task Assigned",
    message: `${assignedByName} assigned you: "${taskTitle}"${contextText}${dueDateText}`,
    actionUrl: "/dashboard/tasks",
    metadata: { taskId, taskTitle, assignedByName, dueDate: dueDate?.toISOString(), applicationId, candidateName },
  });
}

export async function notifyTaskDueSoon({
  taskId,
  taskTitle,
  assignedToId,
  dueDate,
  applicationId,
  candidateName,
}: {
  taskId: string;
  taskTitle: string;
  assignedToId: string;
  dueDate: Date;
  applicationId?: string;
  candidateName?: string;
}) {
  const formattedDate = dueDate.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
  const contextText = candidateName ? ` (${candidateName})` : "";

  return createNotification({
    userId: assignedToId,
    type: "TASK_DUE",
    title: "Task Due Soon",
    message: `"${taskTitle}"${contextText} is due ${formattedDate}`,
    actionUrl: "/dashboard/tasks",
    metadata: { taskId, taskTitle, dueDate: dueDate.toISOString(), applicationId, candidateName },
  });
}

// ==========================================
// Job Notifications (Dashboard Users)
// ==========================================

export async function notifyJobPublished({
  jobId,
  jobTitle,
  publishedByName,
  notifyUserIds,
}: {
  jobId: string;
  jobTitle: string;
  publishedByName: string;
  notifyUserIds: string[];
}) {
  return createNotificationsForUsers(notifyUserIds, {
    type: "JOB_PUBLISHED",
    title: "Job Published",
    message: `${publishedByName} published "${jobTitle}"`,
    actionUrl: `/dashboard/jobs/${jobId}`,
    metadata: { jobId, jobTitle, publishedByName },
  });
}

export async function notifyJobClosed({
  jobId,
  jobTitle,
  closedByName,
  notifyUserIds,
}: {
  jobId: string;
  jobTitle: string;
  closedByName: string;
  notifyUserIds: string[];
}) {
  return createNotificationsForUsers(notifyUserIds, {
    type: "JOB_CLOSED",
    title: "Job Closed",
    message: `${closedByName} closed "${jobTitle}"`,
    actionUrl: `/dashboard/jobs/${jobId}`,
    metadata: { jobId, jobTitle, closedByName },
  });
}

// ==========================================
// Helper to get users to notify
// ==========================================

/**
 * Get all recruiters and hiring managers for a company
 */
export async function getCompanyRecruitersAndManagers(companyId: string) {
  const users = await prisma.user.findMany({
    where: {
      companyId,
      role: { in: ["RECRUITER", "HIRING_MANAGER", "ADMIN"] },
    },
    select: { id: true },
  });
  return users.map((u) => u.id);
}

/**
 * Get the job creator for a specific job
 */
export async function getJobCreator(jobId: string) {
  const job = await prisma.job.findUnique({
    where: { id: jobId },
    select: { createdById: true },
  });
  return job?.createdById;
}

/**
 * Get users to notify for a job-related event
 */
export async function getUsersToNotifyForJob(jobId: string, excludeUserId?: string) {
  const job = await prisma.job.findUnique({
    where: { id: jobId },
    select: {
      createdById: true,
      companyId: true,
    },
  });

  if (!job) return [];

  const companyUsers = await getCompanyRecruitersAndManagers(job.companyId);
  // Include job creator and all company recruiters/managers
  const allUsers = job.createdById
    ? Array.from(new Set([job.createdById, ...companyUsers]))
    : companyUsers;

  return excludeUserId
    ? allUsers.filter((id) => id !== excludeUserId)
    : allUsers;
}

// ==========================================
// Candidate Portal Notifications (existing)
// ==========================================

interface CreateNotificationParams {
  candidateId: string;
  type: CandidateNotificationType;
  title: string;
  message: string;
  actionUrl?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Create a notification for a candidate
 */
export async function createCandidateNotification({
  candidateId,
  type,
  title,
  message,
  actionUrl,
  metadata,
}: CreateNotificationParams) {
  // Get the candidate's account
  const candidate = await prisma.candidate.findUnique({
    where: { id: candidateId },
    select: { accountId: true },
  });

  if (!candidate?.accountId) {
    // Candidate doesn't have a portal account, skip notification
    return null;
  }

  return prisma.candidateNotification.create({
    data: {
      candidateAccountId: candidate.accountId,
      type: type as NotificationType,
      title,
      message,
      actionUrl,
      metadata: (metadata || {}) as Record<string, string | number | boolean | null>,
    },
  });
}

/**
 * Create notification when application status changes
 */
export async function notifyApplicationStatusChange(
  applicationId: string,
  newStatus: string,
  additionalInfo?: { interviewDate?: Date; notes?: string }
) {
  const application = await prisma.application.findUnique({
    where: { id: applicationId },
    include: {
      candidate: true,
      job: {
        include: { company: true },
      },
    },
  });

  if (!application) return null;

  const { candidate, job } = application;

  // Can't send notifications if there's no candidate
  if (!candidate) return null;

  const companyName = job.company?.name || "the company";
  const jobTitle = job.title;

  let notification: CreateNotificationParams | null = null;

  switch (newStatus) {
    case "REVIEWING":
      notification = {
        candidateId: candidate.id,
        type: "APPLICATION_STATUS_UPDATE",
        title: "Application Under Review",
        message: `Your application for ${jobTitle} at ${companyName} is now being reviewed by the hiring team.`,
        actionUrl: `/portal/applications/${applicationId}`,
      };
      break;

    case "SHORTLISTED":
      notification = {
        candidateId: candidate.id,
        type: "APPLICATION_STATUS_UPDATE",
        title: "You've Been Shortlisted!",
        message: `Great news! You've been shortlisted for the ${jobTitle} position at ${companyName}.`,
        actionUrl: `/portal/applications/${applicationId}`,
      };
      break;

    case "INTERVIEW":
      notification = {
        candidateId: candidate.id,
        type: "INTERVIEW_INVITATION",
        title: "Interview Scheduled",
        message: additionalInfo?.interviewDate
          ? `An interview has been scheduled for your ${jobTitle} application at ${companyName}.`
          : `You've been selected for an interview for the ${jobTitle} position at ${companyName}. You'll receive scheduling details soon.`,
        actionUrl: `/portal/applications/${applicationId}`,
        metadata: additionalInfo?.interviewDate
          ? { interviewDate: additionalInfo.interviewDate.toISOString() }
          : undefined,
      };
      break;

    case "OFFER":
      notification = {
        candidateId: candidate.id,
        type: "OFFER_RECEIVED",
        title: "Offer Extended!",
        message: `Congratulations! ${companyName} has extended an offer for the ${jobTitle} position. Please review the offer details.`,
        actionUrl: `/portal/applications/${applicationId}`,
      };
      break;

    case "HIRED":
      notification = {
        candidateId: candidate.id,
        type: "APPLICATION_STATUS_UPDATE",
        title: "Welcome Aboard!",
        message: `Congratulations! You've been officially hired for the ${jobTitle} position at ${companyName}. Your onboarding process will begin soon.`,
        actionUrl: `/portal/applications/${applicationId}`,
      };
      break;

    case "REJECTED":
      notification = {
        candidateId: candidate.id,
        type: "APPLICATION_REJECTED",
        title: "Application Update",
        message: `Thank you for your interest in the ${jobTitle} position at ${companyName}. Unfortunately, we've decided to move forward with other candidates.`,
        actionUrl: `/portal/applications/${applicationId}`,
        metadata: additionalInfo?.notes ? { rejectionNote: additionalInfo.notes } : undefined,
      };
      break;

    case "HIRED_ELSEWHERE":
      // No notification needed - this is an internal status
      break;
  }

  if (notification) {
    return createCandidateNotification(notification);
  }

  return null;
}

/**
 * Create notification when onboarding starts
 */
export async function notifyOnboardingStarted(employeeId: string) {
  const employee = await prisma.employee.findUnique({
    where: { id: employeeId },
    include: {
      candidate: true,
    },
  });

  if (!employee?.candidate || !employee.candidateId) return null;

  return createCandidateNotification({
    candidateId: employee.candidateId,
    type: "ONBOARDING_STARTED",
    title: "Onboarding Started",
    message: `Welcome to the team! Your onboarding process has begun. Please complete your onboarding tasks.`,
    actionUrl: "/portal/onboarding",
    metadata: {
      employeeId: employee.id,
      employeeNumber: employee.employeeId,
    },
  });
}

/**
 * Create notification for document request
 */
export async function notifyDocumentRequested(
  candidateId: string,
  documentType: string,
  dueDate?: Date
) {
  return createCandidateNotification({
    candidateId,
    type: "DOCUMENT_REQUESTED",
    title: "Document Required",
    message: dueDate
      ? `Please upload your ${documentType} by ${dueDate.toLocaleDateString()}.`
      : `Please upload your ${documentType} at your earliest convenience.`,
    actionUrl: "/portal/documents",
    metadata: {
      documentType,
      dueDate: dueDate?.toISOString(),
    },
  });
}
