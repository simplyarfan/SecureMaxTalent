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
          actionUrl: `/dashboard/jobs/${data.jobId}/applicants`,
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
 * Returns hiring managers and recruiters assigned to the job
 */
export async function getUsersToNotifyForJob(jobId: string): Promise<string[]> {
  try {
    const job = await prisma.job.findUnique({
      where: { id: jobId },
      select: {
        createdById: true,
      },
    });

    if (!job) return [];

    // Notify the job creator
    return job.createdById ? [job.createdById] : [];
  } catch (error) {
    console.error("[Notifications] Failed to get users to notify:", error);
    return [];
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
