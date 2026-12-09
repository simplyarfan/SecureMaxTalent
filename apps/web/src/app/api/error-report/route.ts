import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { sendEmail } from "@/lib/smtp-email";
import { getEmailWrapper, createNoticeBox } from "@apex-talent/utils/email";
import { checkRateLimit, getClientIP, RATE_LIMIT_PRESETS } from "@/lib/rate-limit";

// Configuration
const DEVELOPER_EMAIL = process.env.ERROR_ALERT_EMAIL || "syedarfan@securemaxtech.com";
const ERROR_THRESHOLD = 5; // Number of errors in time window to trigger urgent alert
const ERROR_WINDOW_MINUTES = 15; // Time window for error threshold check

/**
 * POST /api/error-report
 * Receives error reports from the frontend error boundary
 * Stores errors in database and sends notifications when needed
 */
export async function POST(request: Request) {
  try {
    // Rate limit to prevent abuse
    const clientIP = getClientIP(request);
    const rateLimitResult = checkRateLimit(`error-report:${clientIP}`, {
      limit: 20,
      windowMs: 60 * 1000, // 20 errors per minute max
    });

    if (!rateLimitResult.success) {
      return NextResponse.json(
        { success: false, error: "Too many error reports" },
        { status: 429 }
      );
    }

    const body = await request.json();
    const {
      errorId,
      boundaryId,
      message,
      stack,
      componentStack,
      url,
      userAgent,
      timestamp,
    } = body;

    if (!errorId || !message) {
      return NextResponse.json(
        { success: false, error: "Missing required fields" },
        { status: 400 }
      );
    }

    // Store error in database
    const errorLog = await prisma.errorLog.create({
      data: {
        errorId,
        message,
        stack: stack?.substring(0, 10000), // Limit stack trace length
        componentStack: componentStack?.substring(0, 10000),
        url,
        userAgent,
        boundaryId,
        severity: "ERROR",
        metadata: { timestamp, clientIP },
      },
    });

    // Check recent error count to decide if urgent alert is needed
    const windowStart = new Date(Date.now() - ERROR_WINDOW_MINUTES * 60 * 1000);
    const recentErrorCount = await prisma.errorLog.count({
      where: {
        createdAt: { gte: windowStart },
        resolved: false,
      },
    });

    // Send urgent alert if error threshold exceeded
    if (recentErrorCount >= ERROR_THRESHOLD && recentErrorCount % ERROR_THRESHOLD === 0) {
      await sendUrgentErrorAlert(recentErrorCount, errorLog);
    }

    return NextResponse.json({
      success: true,
      errorId: errorLog.id,
    });
  } catch (error) {
    console.error("Error storing error report:", error);
    return NextResponse.json(
      { success: false, error: "Failed to store error report" },
      { status: 500 }
    );
  }
}

/**
 * GET /api/error-report
 * Returns error summary (for admin dashboard)
 */
export async function GET(request: Request) {
  try {
    // Get error stats for last 24 hours
    const last24Hours = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const lastWeek = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const [todayCount, weekCount, unresolvedCount, recentErrors] = await Promise.all([
      prisma.errorLog.count({
        where: { createdAt: { gte: last24Hours } },
      }),
      prisma.errorLog.count({
        where: { createdAt: { gte: lastWeek } },
      }),
      prisma.errorLog.count({
        where: { resolved: false },
      }),
      prisma.errorLog.findMany({
        where: { createdAt: { gte: last24Hours } },
        orderBy: { createdAt: "desc" },
        take: 20,
        select: {
          id: true,
          errorId: true,
          message: true,
          url: true,
          severity: true,
          resolved: true,
          createdAt: true,
        },
      }),
    ]);

    return NextResponse.json({
      success: true,
      data: {
        stats: {
          today: todayCount,
          week: weekCount,
          unresolved: unresolvedCount,
        },
        recentErrors,
      },
    });
  } catch (error) {
    console.error("Error fetching error stats:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch error stats" },
      { status: 500 }
    );
  }
}

/**
 * Send urgent error alert when many errors occur in a short time
 */
async function sendUrgentErrorAlert(
  errorCount: number,
  latestError: { id: string; errorId: string; message: string; url: string | null }
) {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

  const content = `
    <h2 style="margin: 0 0 24px 0; color: #DC2626; font-size: 20px; font-weight: 600;">
      ⚠️ Urgent: High Error Rate Detected
    </h2>

    <p style="margin: 0 0 16px 0; color: #374151; font-size: 15px; line-height: 1.6;">
      <strong>${errorCount} errors</strong> have been recorded in the last ${ERROR_WINDOW_MINUTES} minutes.
      This may indicate a significant issue that requires immediate attention.
    </p>

    <!-- Latest Error Details -->
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color: #FEF2F2; border: 1px solid #FECACA; border-radius: 8px; margin: 24px 0;">
      <tr>
        <td style="padding: 24px;">
          <p style="margin: 0 0 12px 0; color: #991B1B; font-size: 13px; font-weight: 600; text-transform: uppercase;">
            Latest Error
          </p>
          <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="width: 100%;">
            <tr>
              <td style="padding: 6px 0; color: #991B1B; font-size: 13px; width: 100px;"><strong>Error ID:</strong></td>
              <td style="padding: 6px 0; color: #1F2937; font-size: 13px; font-family: monospace;">${escapeHtml(latestError.errorId)}</td>
            </tr>
            <tr>
              <td style="padding: 6px 0; color: #991B1B; font-size: 13px;"><strong>Message:</strong></td>
              <td style="padding: 6px 0; color: #1F2937; font-size: 13px;">${escapeHtml(latestError.message.substring(0, 200))}</td>
            </tr>
            ${latestError.url ? `
            <tr>
              <td style="padding: 6px 0; color: #991B1B; font-size: 13px;"><strong>URL:</strong></td>
              <td style="padding: 6px 0; color: #1F2937; font-size: 13px;">${escapeHtml(latestError.url)}</td>
            </tr>
            ` : ""}
            <tr>
              <td style="padding: 6px 0; color: #991B1B; font-size: 13px;"><strong>Time:</strong></td>
              <td style="padding: 6px 0; color: #1F2937; font-size: 13px;">${new Date().toISOString()}</td>
            </tr>
          </table>
        </td>
      </tr>
    </table>

    ${createNoticeBox(
      "<strong>Action Required:</strong> Please investigate the application logs and database for more details. Users may be experiencing issues.",
      "warning"
    )}

    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="margin: 24px 0;">
      <tr>
        <td align="center">
          <a href="${appUrl}/dashboard" style="display: inline-block; background-color: #DC2626; color: #ffffff; text-decoration: none; padding: 12px 24px; border-radius: 6px; font-weight: 500; font-size: 14px;">
            View Dashboard
          </a>
        </td>
      </tr>
    </table>
  `;

  const html = getEmailWrapper(content, "Urgent: High Error Rate - SecureMax Talent", { portalType: "hr" });

  try {
    await sendEmail({
      to: DEVELOPER_EMAIL,
      subject: `🚨 URGENT: ${errorCount} errors in last ${ERROR_WINDOW_MINUTES} minutes - SecureMax Talent`,
      html,
    });
  } catch (emailError) {
    console.error("Failed to send urgent error alert:", emailError);
  }
}

/**
 * Escape HTML to prevent XSS in emails
 */
function escapeHtml(text: string): string {
  const map: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;",
  };
  return text.replace(/[&<>"']/g, (m) => map[m]);
}
