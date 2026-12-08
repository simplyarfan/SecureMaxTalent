// Notification stubs for careers app
// These forward to the main API for actual notification handling

import prisma from "./db";
import { NotificationType } from "@prisma/client";
import { cacheInvalidatePattern } from "./redis";

interface NewApplicationNotification {
  applicationId: string;
  candidateName: string;
  jobTitle: string;
  jobId: string;
  notifyUserIds: string[];
}

interface CandidateNotification {
  candidateAccountId: string;
  type: NotificationType;
  title: string;
  message: string;
  actionUrl?: string;
}

/**
 * Notify dashboard users about a new application
 * Creates in-app notifications for recruiters/hiring managers
 */
export async function notifyNewApplication(
  data: NewApplicationNotification
): Promise<void> {
  try {
    // Create notifications for each user
    for (const userId of data.notifyUserIds) {
      await prisma.notification.create({
        data: {
          userId,
          type: NotificationType.APPLICATION_RECEIVED,
          title: "New Application Received",
          message: `${data.candidateName} applied for ${data.jobTitle}`,
          actionUrl: `/dashboard/jobs/${data.jobId}/applicants/${data.applicationId}`,
          read: false,
        },
      });

      // Invalidate the notification cache for this user so the web app sees the new notification immediately
      cacheInvalidatePattern(`notifications:${userId}:*`).catch((err) =>
        console.error(`[Notifications] Failed to invalidate cache for user ${userId}:`, err)
      );
    }
    console.log(`[Notifications] Notified ${data.notifyUserIds.length} users about new application`);
  } catch (error) {
    console.error("[Notifications] Failed to create notifications:", error);
  }
}

/**
 * Get users who should be notified about applications for a job
 * Returns all ADMIN and RECRUITER users in the company, plus the job creator
 */
export async function getUsersToNotifyForJob(jobId: string): Promise<string[]> {
  try {
    const job = await prisma.job.findUnique({
      where: { id: jobId },
      select: {
        createdById: true,
        companyId: true,
      },
    });

    if (!job) return [];

    // Get all ADMIN and RECRUITER users in the same company
    const companyUsers = await prisma.user.findMany({
      where: {
        companyId: job.companyId,
        role: {
          in: ["ADMIN", "RECRUITER"],
        },
      },
      select: {
        id: true,
      },
    });

    // Combine job creator with company admins/recruiters, deduplicate
    const userIds = new Set<string>();

    // Add the job creator
    if (job.createdById) {
      userIds.add(job.createdById);
    }

    // Add all admins and recruiters
    for (const user of companyUsers) {
      userIds.add(user.id);
    }

    return Array.from(userIds);
  } catch (error) {
    console.error("[Notifications] Failed to get users to notify:", error);
    return [];
  }
}

interface ApplicationWithdrawnNotification {
  applicationId: string;
  candidateName: string;
  candidateEmail?: string;
  jobId: string;
  jobTitle: string;
  reason: string;
  reasonCategory: string;
}

/**
 * Notify dashboard users about an application withdrawal
 */
export async function notifyApplicationWithdrawn(
  data: ApplicationWithdrawnNotification
): Promise<void> {
  try {
    const userIds = await getUsersToNotifyForJob(data.jobId);

    for (const userId of userIds) {
      await prisma.notification.create({
        data: {
          userId,
          type: NotificationType.APPLICATION_WITHDRAWN,
          title: "Application Withdrawn",
          message: `${data.candidateName} has withdrawn their application for ${data.jobTitle}`,
          actionUrl: `/dashboard/jobs/${data.jobId}/applicants/${data.applicationId}`,
          read: false,
          metadata: {
            applicationId: data.applicationId,
            jobId: data.jobId,
            jobTitle: data.jobTitle,
            candidateName: data.candidateName,
            candidateEmail: data.candidateEmail,
            reason: data.reason,
            reasonCategory: data.reasonCategory,
          },
        },
      });

      // Invalidate the notification cache for this user
      cacheInvalidatePattern(`notifications:${userId}:*`).catch((err) =>
        console.error(`[Notifications] Failed to invalidate cache for user ${userId}:`, err)
      );
    }
    console.log(`[Notifications] Notified ${userIds.length} users about application withdrawal`);
  } catch (error) {
    console.error("[Notifications] Failed to create withdrawal notifications:", error);
  }
}

/**
 * Create a notification for a candidate in their portal
 */
export async function createCandidateNotification(
  data: CandidateNotification
): Promise<void> {
  try {
    await prisma.candidateNotification.create({
      data: {
        candidateAccountId: data.candidateAccountId,
        type: data.type,
        title: data.title,
        message: data.message,
        actionUrl: data.actionUrl,
        read: false,
      },
    });
    console.log(`[Notifications] Created candidate notification for ${data.candidateAccountId}`);
  } catch (error) {
    console.error("[Notifications] Failed to create candidate notification:", error);
  }
}
