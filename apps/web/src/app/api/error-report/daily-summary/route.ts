import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { sendEmail } from "@/lib/smtp-email";
import { getEmailWrapper, createNoticeBox } from "@apex-talent/utils/email";

// Configuration
const DEVELOPER_EMAIL = process.env.ERROR_ALERT_EMAIL || "syedarfan@securemaxtech.com";
const CRON_SECRET = process.env.CRON_SECRET; // Optional secret to protect the endpoint
const IS_LOCAL_ENV = process.env.NODE_ENV === "development" || process.env.NODE_ENV === "test";

/**
 * GET /api/error-report/daily-summary
 * Sends a daily error summary email
 *
 * Can be called by:
 * - Vercel Cron (add to vercel.json)
 * - External cron service (cron-job.org, etc.)
 * - Manually for testing
 *
 * Set CRON_SECRET env var to protect this endpoint
 */
export async function GET(request: Request) {
  try {
    if (!CRON_SECRET && !IS_LOCAL_ENV) {
      return NextResponse.json(
        { success: false, error: "CRON_SECRET is required in this environment" },
        { status: 503 }
      );
    }

    if (CRON_SECRET) {
      const authHeader = request.headers.get("authorization");
      if (authHeader !== `Bearer ${CRON_SECRET}`) {
        return NextResponse.json(
          { success: false, error: "Unauthorized" },
          { status: 401 }
        );
      }
    }

    // Get error stats for last 24 hours
    const last24Hours = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const [
      totalErrors,
      criticalErrors,
      unresolvedErrors,
      errorsByUrl,
      errorsByMessage,
    ] = await Promise.all([
      // Total errors today
      prisma.errorLog.count({
        where: { createdAt: { gte: last24Hours } },
      }),
      // Critical errors
      prisma.errorLog.count({
        where: {
          createdAt: { gte: last24Hours },
          severity: "CRITICAL",
        },
      }),
      // Unresolved errors
      prisma.errorLog.count({
        where: { resolved: false },
      }),
      // Top URLs with errors
      prisma.errorLog.groupBy({
        by: ["url"],
        where: { createdAt: { gte: last24Hours } },
        _count: { id: true },
        orderBy: { _count: { id: "desc" } },
        take: 5,
      }),
      // Top error messages
      prisma.errorLog.groupBy({
        by: ["message"],
        where: { createdAt: { gte: last24Hours } },
        _count: { id: true },
        orderBy: { _count: { id: "desc" } },
        take: 5,
      }),
    ]);

    // Skip sending if no errors
    if (totalErrors === 0) {
      return NextResponse.json({
        success: true,
        message: "No errors in the last 24 hours - no email sent",
      });
    }

    // Send summary email
    await sendDailySummaryEmail({
      totalErrors,
      criticalErrors,
      unresolvedErrors,
      errorsByUrl,
      errorsByMessage,
    });

    return NextResponse.json({
      success: true,
      message: `Daily summary sent to ${DEVELOPER_EMAIL}`,
      stats: { totalErrors, criticalErrors, unresolvedErrors },
    });
  } catch (error) {
    console.error("Error generating daily summary:", error);
    return NextResponse.json(
      { success: false, error: "Failed to generate daily summary" },
      { status: 500 }
    );
  }
}

interface DailySummaryData {
  totalErrors: number;
  criticalErrors: number;
  unresolvedErrors: number;
  errorsByUrl: Array<{ url: string | null; _count: { id: number } }>;
  errorsByMessage: Array<{ message: string; _count: { id: number } }>;
}

async function sendDailySummaryEmail(data: DailySummaryData) {
  const { totalErrors, criticalErrors, unresolvedErrors, errorsByUrl, errorsByMessage } = data;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const date = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  // Determine severity
  const severityColor = criticalErrors > 0 ? "#DC2626" : totalErrors > 10 ? "#F59E0B" : "#059669";
  const severityLabel = criticalErrors > 0 ? "Critical Issues" : totalErrors > 10 ? "Attention Needed" : "Normal";

  const content = `
    <h2 style="margin: 0 0 24px 0; color: #111827; font-size: 20px; font-weight: 600;">
      Daily Error Report - ${date}
    </h2>

    <!-- Summary Stats -->
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">
      <tr>
        <td style="padding: 0 8px 16px 0; width: 33%;">
          <div style="background: #F3F4F6; border-radius: 8px; padding: 16px; text-align: center;">
            <div style="font-size: 28px; font-weight: 700; color: ${severityColor};">${totalErrors}</div>
            <div style="font-size: 12px; color: #6B7280; margin-top: 4px;">Errors Today</div>
          </div>
        </td>
        <td style="padding: 0 8px 16px 8px; width: 33%;">
          <div style="background: #FEF2F2; border-radius: 8px; padding: 16px; text-align: center;">
            <div style="font-size: 28px; font-weight: 700; color: #DC2626;">${criticalErrors}</div>
            <div style="font-size: 12px; color: #6B7280; margin-top: 4px;">Critical</div>
          </div>
        </td>
        <td style="padding: 0 0 16px 8px; width: 33%;">
          <div style="background: #FEF3C7; border-radius: 8px; padding: 16px; text-align: center;">
            <div style="font-size: 28px; font-weight: 700; color: #D97706;">${unresolvedErrors}</div>
            <div style="font-size: 12px; color: #6B7280; margin-top: 4px;">Unresolved</div>
          </div>
        </td>
      </tr>
    </table>

    <!-- Status Badge -->
    <div style="margin: 16px 0; text-align: center;">
      <span style="display: inline-block; background-color: ${severityColor}20; color: ${severityColor}; padding: 8px 16px; border-radius: 20px; font-size: 13px; font-weight: 600;">
        ${severityLabel}
      </span>
    </div>

    ${errorsByMessage.length > 0 ? `
    <!-- Top Error Messages -->
    <div style="margin: 24px 0;">
      <h3 style="margin: 0 0 12px 0; color: #111827; font-size: 14px; font-weight: 600;">
        Most Common Errors
      </h3>
      <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background: #F9FAFB; border: 1px solid #E5E7EB; border-radius: 8px;">
        ${errorsByMessage.map((e, i) => `
        <tr style="${i < errorsByMessage.length - 1 ? "border-bottom: 1px solid #E5E7EB;" : ""}">
          <td style="padding: 12px; color: #374151; font-size: 13px;">
            ${escapeHtml(e.message.substring(0, 60))}${e.message.length > 60 ? "..." : ""}
          </td>
          <td style="padding: 12px; text-align: right; width: 60px;">
            <span style="background: #E5E7EB; color: #374151; padding: 4px 8px; border-radius: 12px; font-size: 12px; font-weight: 500;">
              ${e._count.id}
            </span>
          </td>
        </tr>
        `).join("")}
      </table>
    </div>
    ` : ""}

    ${errorsByUrl.filter(e => e.url).length > 0 ? `
    <!-- Top URLs with Errors -->
    <div style="margin: 24px 0;">
      <h3 style="margin: 0 0 12px 0; color: #111827; font-size: 14px; font-weight: 600;">
        Pages with Most Errors
      </h3>
      <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background: #F9FAFB; border: 1px solid #E5E7EB; border-radius: 8px;">
        ${errorsByUrl.filter(e => e.url).map((e, i, arr) => `
        <tr style="${i < arr.length - 1 ? "border-bottom: 1px solid #E5E7EB;" : ""}">
          <td style="padding: 12px; color: #374151; font-size: 13px; font-family: monospace;">
            ${escapeHtml((e.url || "").replace(/^https?:\/\/[^/]+/, "").substring(0, 50))}
          </td>
          <td style="padding: 12px; text-align: right; width: 60px;">
            <span style="background: #E5E7EB; color: #374151; padding: 4px 8px; border-radius: 12px; font-size: 12px; font-weight: 500;">
              ${e._count.id}
            </span>
          </td>
        </tr>
        `).join("")}
      </table>
    </div>
    ` : ""}

    ${criticalErrors > 0 ? createNoticeBox(
      `<strong>Action Required:</strong> ${criticalErrors} critical error(s) detected. Please investigate immediately.`,
      "warning"
    ) : ""}

    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="margin: 24px 0;">
      <tr>
        <td align="center">
          <a href="${appUrl}/dashboard" style="display: inline-block; background-color: #2563EB; color: #ffffff; text-decoration: none; padding: 12px 24px; border-radius: 6px; font-weight: 500; font-size: 14px;">
            View Dashboard
          </a>
        </td>
      </tr>
    </table>

    <p style="margin: 24px 0 0 0; color: #6B7280; font-size: 12px; text-align: center;">
      This is an automated daily error report from SecureMax Talent.
      <br>
      To adjust these notifications, update your error monitoring settings.
    </p>
  `;

  const html = getEmailWrapper(content, `Daily Error Report - ${date}`, { portalType: "hr" });

  await sendEmail({
    to: DEVELOPER_EMAIL,
    subject: `📊 Daily Error Report: ${totalErrors} error${totalErrors !== 1 ? "s" : ""} - SecureMax Talent`,
    html,
  });

}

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
