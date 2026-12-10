import prisma from "./db";
import { encrypt, decrypt } from "./encryption";
import { memDelete } from "./memory-cache";

// ============================================
// Configuration
// ============================================

const MICROSOFT_CLIENT_ID = process.env.MICROSOFT_CLIENT_ID || "";
const MICROSOFT_CLIENT_SECRET = process.env.MICROSOFT_CLIENT_SECRET || "";
const MICROSOFT_TENANT_ID = process.env.MICROSOFT_TENANT_ID || "common";
const REDIRECT_URI = process.env.NEXT_PUBLIC_APP_URL
  ? `${process.env.NEXT_PUBLIC_APP_URL}/api/auth/microsoft/callback`
  : "http://localhost:3000/api/auth/microsoft/callback";

// Microsoft Graph API endpoints
const AUTHORITY_URL = `https://login.microsoftonline.com/${MICROSOFT_TENANT_ID}`;
const GRAPH_API_URL = "https://graph.microsoft.com/v1.0";

// Scopes for sending email, calendar and Teams access (the app never reads mail, so Mail.Read is not asked for)
// Each must also be listed under API permissions in the Azure app registration
// offline_access is required to get refresh tokens
const SCOPES = [
  "offline_access",
  "User.Read",
  "Mail.Send",
  "Calendars.ReadWrite",
  "OnlineMeetings.ReadWrite",
].join(" ");

// ============================================
// Types
// ============================================

export interface TokenResponse {
  accessToken: string;
  refreshToken: string;
  expiresAt: Date;
  email: string;
  // Display name from the Microsoft profile, used when Microsoft sign-in creates the account
  name?: string;
}

export interface EmailOptions {
  to: string | string[];
  subject: string;
  htmlBody: string;
  cc?: string[];
  bcc?: string[];
  attachments?: Array<{
    name: string;
    contentType: string;
    contentBytes: string; // Base64 encoded
  }>;
}

export interface MeetingOptions {
  subject: string;
  startDateTime: string; // ISO 8601 format
  endDateTime: string; // ISO 8601 format
  attendees: string[];
  description?: string;
}

export interface MeetingInfo {
  id: string;
  joinUrl: string;
  subject: string;
  startDateTime: string;
  endDateTime: string;
}

// ============================================
// OAuth Flow
// ============================================

/**
 * Generate Microsoft OAuth authorization URL
 * @param state - State parameter for CSRF protection
 * @param mode - "login" for login flow, "connect" for email connection
 */
export function getMicrosoftAuthUrl(state: string, mode: "login" | "connect" = "connect"): string {
  const params = new URLSearchParams({
    client_id: MICROSOFT_CLIENT_ID,
    response_type: "code",
    redirect_uri: REDIRECT_URI,
    response_mode: "query",
    scope: SCOPES,
    state: `${mode}:${state}`,
    prompt: "select_account", // Let user select account without forcing consent
  });

  return `${AUTHORITY_URL}/oauth2/v2.0/authorize?${params.toString()}`;
}

// Admin consent must target a real directory, so "common" falls back to "organizations"
const ADMIN_CONSENT_TENANT = MICROSOFT_TENANT_ID === "common" ? "organizations" : MICROSOFT_TENANT_ID;

/**
 * Microsoft's one-time "approve for the whole organisation" page.
 * A Microsoft 365 admin approves the mail, calendar and Teams permissions once, after which
 * nobody at SecureMax sees a permissions screen when they sign in with Microsoft.
 * @param state - State parameter for CSRF protection
 */
export function getAdminConsentUrl(state: string): string {
  const params = new URLSearchParams({
    client_id: MICROSOFT_CLIENT_ID,
    redirect_uri: REDIRECT_URI,
    scope: "https://graph.microsoft.com/.default",
    state: `consent:${state}`,
  });

  return `https://login.microsoftonline.com/${ADMIN_CONSENT_TENANT}/v2.0/adminconsent?${params.toString()}`;
}

/**
 * Exchange authorization code for tokens
 */
export async function exchangeCodeForTokens(code: string): Promise<TokenResponse> {
  const response = await fetch(`${AUTHORITY_URL}/oauth2/v2.0/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      client_id: MICROSOFT_CLIENT_ID,
      client_secret: MICROSOFT_CLIENT_SECRET,
      code,
      redirect_uri: REDIRECT_URI,
      grant_type: "authorization_code",
      scope: SCOPES,
    }),
  });

  if (!response.ok) {
    const error = await response.json();
    console.error("Token exchange error:", error);
    throw new Error(error.error_description || "Failed to exchange code for tokens");
  }

  const data = await response.json();

  // Get user email from Graph API
  const userResponse = await fetch(`${GRAPH_API_URL}/me`, {
    headers: {
      Authorization: `Bearer ${data.access_token}`,
    },
  });

  if (!userResponse.ok) {
    throw new Error("Failed to get user info from Microsoft Graph");
  }

  const userData = await userResponse.json();

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: new Date(Date.now() + data.expires_in * 1000),
    email: userData.mail || userData.userPrincipalName,
    name: typeof userData.displayName === "string" ? userData.displayName : undefined,
  };
}

/**
 * Refresh access token using refresh token
 */
export async function refreshAccessToken(refreshToken: string): Promise<TokenResponse> {
  const response = await fetch(`${AUTHORITY_URL}/oauth2/v2.0/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      client_id: MICROSOFT_CLIENT_ID,
      client_secret: MICROSOFT_CLIENT_SECRET,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
      scope: SCOPES,
    }),
  });

  if (!response.ok) {
    const error = await response.json();
    console.error("Token refresh error:", error);
    throw new Error(error.error_description || "Failed to refresh token");
  }

  const data = await response.json();

  // Get user email from Graph API
  const userResponse = await fetch(`${GRAPH_API_URL}/me`, {
    headers: {
      Authorization: `Bearer ${data.access_token}`,
    },
  });

  const userData = userResponse.ok ? await userResponse.json() : { mail: "", userPrincipalName: "" };

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token || refreshToken,
    expiresAt: new Date(Date.now() + data.expires_in * 1000),
    email: userData.mail || userData.userPrincipalName || "",
  };
}

// ============================================
// Token Management
// ============================================

/**
 * Get valid access token for a user, refreshing if necessary
 */
export async function getValidAccessToken(userId: string): Promise<string | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      microsoftConnected: true,
      microsoftAccessToken: true,
      microsoftRefreshToken: true,
      microsoftTokenExpiry: true,
    },
  });

  if (!user?.microsoftConnected || !user.microsoftAccessToken || !user.microsoftRefreshToken) {
    return null;
  }

  // Check if token is expired (with 5 minute buffer)
  const isExpired = user.microsoftTokenExpiry
    ? new Date(user.microsoftTokenExpiry).getTime() < Date.now() + 5 * 60 * 1000
    : true;

  if (!isExpired) {
    // Decrypt and return existing token
    return decrypt(user.microsoftAccessToken);
  }

  // Token is expired, refresh it
  try {
    const decryptedRefreshToken = decrypt(user.microsoftRefreshToken);
    const tokens = await refreshAccessToken(decryptedRefreshToken);

    // Update user with new tokens
    await prisma.user.update({
      where: { id: userId },
      data: {
        microsoftAccessToken: encrypt(tokens.accessToken),
        microsoftRefreshToken: encrypt(tokens.refreshToken),
        microsoftTokenExpiry: tokens.expiresAt,
      },
    });

    return tokens.accessToken;
  } catch (error) {
    console.error("Failed to refresh Microsoft token:", error);
    // Mark as disconnected if refresh fails
    await prisma.user.update({
      where: { id: userId },
      data: {
        microsoftConnected: false,
        microsoftAccessToken: null,
        microsoftRefreshToken: null,
        microsoftTokenExpiry: null,
      },
    });
    return null;
  }
}

/**
 * Save Microsoft OAuth tokens for a user
 */
export async function saveMicrosoftTokens(
  userId: string,
  tokens: TokenResponse
): Promise<void> {
  await prisma.user.update({
    where: { id: userId },
    data: {
      microsoftConnected: true,
      microsoftEmail: tokens.email,
      microsoftAccessToken: encrypt(tokens.accessToken),
      microsoftRefreshToken: encrypt(tokens.refreshToken),
      microsoftTokenExpiry: tokens.expiresAt,
    },
  });
  // The signed-in user is cached for a minute; drop it so "Connected" shows straight away
  memDelete(`auth_user:${userId}:*`);
}

/**
 * Disconnect Microsoft account from a user
 */
export async function disconnectMicrosoftAccount(userId: string): Promise<void> {
  await prisma.user.update({
    where: { id: userId },
    data: {
      microsoftConnected: false,
      microsoftEmail: null,
      microsoftAccessToken: null,
      microsoftRefreshToken: null,
      microsoftTokenExpiry: null,
    },
  });
  memDelete(`auth_user:${userId}:*`);
}

// ============================================
// Email Sending
// ============================================

/**
 * Send an email using Microsoft Graph API
 */
export async function sendEmail(
  userId: string,
  options: EmailOptions
): Promise<{ success: boolean; messageId?: string; error?: string }> {
  const accessToken = await getValidAccessToken(userId);
  if (!accessToken) {
    return { success: false, error: "Microsoft account not connected or token expired" };
  }

  // Build recipients array
  const toRecipients = Array.isArray(options.to)
    ? options.to.map((email) => ({ emailAddress: { address: email } }))
    : [{ emailAddress: { address: options.to } }];

  const ccRecipients = options.cc?.map((email) => ({ emailAddress: { address: email } })) || [];
  const bccRecipients = options.bcc?.map((email) => ({ emailAddress: { address: email } })) || [];

  // Build attachments array
  const attachments = options.attachments?.map((att) => ({
    "@odata.type": "#microsoft.graph.fileAttachment",
    name: att.name,
    contentType: att.contentType,
    contentBytes: att.contentBytes,
  })) || [];

  const emailPayload = {
    message: {
      subject: options.subject,
      body: {
        contentType: "HTML",
        content: options.htmlBody,
      },
      toRecipients,
      ccRecipients,
      bccRecipients,
      attachments,
    },
    saveToSentItems: true,
  };

  try {
    const response = await fetch(`${GRAPH_API_URL}/me/sendMail`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(emailPayload),
    });

    if (!response.ok) {
      const error = await response.json();
      console.error("Send email error:", error);
      return {
        success: false,
        error: error.error?.message || "Failed to send email",
      };
    }

    // Get message ID from sent items (optional, for tracking)
    // Note: sendMail doesn't return the message ID directly
    return { success: true };
  } catch (error) {
    console.error("Send email error:", error);
    return { success: false, error: "Failed to send email" };
  }
}

// ============================================
// Teams Meeting
// ============================================

/**
 * Create a Teams online meeting
 */
export async function createTeamsMeeting(
  userId: string,
  options: MeetingOptions
): Promise<{ success: boolean; meeting?: MeetingInfo; error?: string }> {
  const accessToken = await getValidAccessToken(userId);
  if (!accessToken) {
    return { success: false, error: "Microsoft account not connected or token expired" };
  }

  // Use /me/onlineMeetings endpoint to create Teams meeting WITHOUT automatic invitations
  // This way we only send our custom email template, not Microsoft's default meeting invite
  const meetingPayload = {
    subject: options.subject,
    startDateTime: options.startDateTime,
    endDateTime: options.endDateTime,
    participants: {
      attendees: options.attendees.map((email) => ({
        upn: email,
      })),
    },
  };

  try {
    // Create online meeting (NO automatic invitation emails sent)
    const response = await fetch(`${GRAPH_API_URL}/me/onlineMeetings`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(meetingPayload),
    });

    if (!response.ok) {
      const error = await response.json();
      console.error("Create meeting error:", JSON.stringify(error, null, 2));
      return {
        success: false,
        error: error.error?.message || "Failed to create Teams meeting",
      };
    }

    const data = await response.json();

    // /me/onlineMeetings endpoint returns joinUrl directly (not nested)
    const joinUrl = data.joinUrl || data.joinWebUrl;

    if (!joinUrl) {
      console.error("Teams meeting created but no join URL found in response:", JSON.stringify(data, null, 2));
      return {
        success: false,
        error: "Teams meeting created but no join URL was returned. Check Microsoft Teams license.",
      };
    }

    return {
      success: true,
      meeting: {
        id: data.id,
        joinUrl,
        subject: data.subject,
        startDateTime: data.startDateTime,
        endDateTime: data.endDateTime,
      },
    };
  } catch (error) {
    console.error("Create meeting error:", error);
    return { success: false, error: `Failed to create Teams meeting: ${error instanceof Error ? error.message : 'Unknown error'}` };
  }
}

/**
 * Update a Teams online meeting (time/date changes)
 * Uses /me/onlineMeetings/{meetingId} endpoint - NO automatic invitation emails sent
 */
export async function updateTeamsMeeting(
  userId: string,
  meetingId: string,
  options: Partial<MeetingOptions>
): Promise<{ success: boolean; error?: string }> {
  const accessToken = await getValidAccessToken(userId);
  if (!accessToken) {
    return { success: false, error: "Microsoft account not connected or token expired" };
  }

  // Build update payload for /me/onlineMeetings/{meetingId} endpoint
  const updatePayload: Record<string, unknown> = {};

  if (options.subject) updatePayload.subject = options.subject;
  if (options.startDateTime) updatePayload.startDateTime = options.startDateTime;
  if (options.endDateTime) updatePayload.endDateTime = options.endDateTime;
  if (options.attendees) {
    updatePayload.participants = {
      attendees: options.attendees.map((email) => ({
        upn: email,
      })),
    };
  }

  try {
    const response = await fetch(`${GRAPH_API_URL}/me/onlineMeetings/${meetingId}`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(updatePayload),
    });

    if (!response.ok) {
      const error = await response.json();
      console.error("Update meeting error:", JSON.stringify(error, null, 2));
      return { success: false, error: error.error?.message || "Failed to update meeting" };
    }

    return { success: true };
  } catch (error) {
    console.error("Update meeting error:", error);
    return { success: false, error: `Failed to update meeting: ${error instanceof Error ? error.message : 'Unknown error'}` };
  }
}

/**
 * Delete a Teams online meeting created with createTeamsMeeting.
 * A meeting that is already gone (404) counts as deleted.
 */
export async function deleteTeamsMeeting(
  userId: string,
  meetingId: string
): Promise<{ success: boolean; error?: string }> {
  const accessToken = await getValidAccessToken(userId);
  if (!accessToken) {
    return { success: false, error: "Microsoft account not connected or token expired" };
  }

  try {
    const response = await fetch(`${GRAPH_API_URL}/me/onlineMeetings/${meetingId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!response.ok && response.status !== 404) {
      const error = await response.json().catch(() => ({}));
      return { success: false, error: error.error?.message || "Failed to delete Teams meeting" };
    }

    return { success: true };
  } catch (error) {
    console.error("Delete Teams meeting error:", error);
    return { success: false, error: "Failed to delete Teams meeting" };
  }
}

// ============================================
// Calendar Events
// ============================================
// Interview events go on the interviewer's own Outlook calendar only, with no
// attendees, so Outlook sends no invitations of its own. Candidates get our
// branded email with an .ics file instead (see lib/interview-service.ts).

export interface CalendarEventOptions {
  subject: string;
  start: Date;
  end: Date;
  /** Plain text body; line breaks are kept */
  body?: string;
  location?: string;
  joinUrl?: string;
}

/** Graph wants a local date-time plus a separate time zone, so send UTC without the "Z" */
function toGraphDateTime(date: Date) {
  return { dateTime: date.toISOString().slice(0, 19), timeZone: "UTC" };
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function buildEventPayload(options: Partial<CalendarEventOptions>): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  if (options.subject) payload.subject = options.subject;
  if (options.start) payload.start = toGraphDateTime(options.start);
  if (options.end) payload.end = toGraphDateTime(options.end);
  if (options.location !== undefined) payload.location = { displayName: options.location || "" };
  if (options.body !== undefined || options.joinUrl) {
    let html = escapeHtml(options.body || "").replace(/\n/g, "<br>");
    if (options.joinUrl) {
      html += `<br><br><a href="${encodeURI(options.joinUrl)}">Join the Microsoft Teams meeting</a>`;
    }
    payload.body = { contentType: "HTML", content: html };
  }
  return payload;
}

/**
 * Create an event on the user's own Outlook calendar.
 */
export async function createCalendarEvent(
  userId: string,
  options: CalendarEventOptions
): Promise<{ success: boolean; eventId?: string; error?: string }> {
  const accessToken = await getValidAccessToken(userId);
  if (!accessToken) {
    return { success: false, error: "Microsoft account not connected or token expired" };
  }

  try {
    const response = await fetch(`${GRAPH_API_URL}/me/events`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        ...buildEventPayload(options),
        isReminderOn: true,
        reminderMinutesBeforeStart: 15,
        showAs: "busy",
      }),
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      console.error("Create calendar event error:", JSON.stringify(error));
      return { success: false, error: error.error?.message || "Failed to create calendar event" };
    }

    const data = await response.json();
    return { success: true, eventId: data.id };
  } catch (error) {
    console.error("Create calendar event error:", error);
    return { success: false, error: "Failed to create calendar event" };
  }
}

/**
 * Update an event on the user's own Outlook calendar.
 */
export async function updateCalendarEvent(
  userId: string,
  eventId: string,
  options: Partial<CalendarEventOptions>
): Promise<{ success: boolean; error?: string }> {
  const accessToken = await getValidAccessToken(userId);
  if (!accessToken) {
    return { success: false, error: "Microsoft account not connected or token expired" };
  }

  try {
    const response = await fetch(`${GRAPH_API_URL}/me/events/${eventId}`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(buildEventPayload(options)),
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      console.error("Update calendar event error:", JSON.stringify(error));
      return { success: false, error: error.error?.message || "Failed to update calendar event" };
    }

    return { success: true };
  } catch (error) {
    console.error("Update calendar event error:", error);
    return { success: false, error: "Failed to update calendar event" };
  }
}

/**
 * Delete an event from the user's own Outlook calendar.
 * An event that is already gone (404) counts as deleted.
 */
export async function deleteCalendarEvent(
  userId: string,
  eventId: string
): Promise<{ success: boolean; error?: string }> {
  const accessToken = await getValidAccessToken(userId);
  if (!accessToken) {
    return { success: false, error: "Microsoft account not connected or token expired" };
  }

  try {
    const response = await fetch(`${GRAPH_API_URL}/me/events/${eventId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!response.ok && response.status !== 404) {
      const error = await response.json().catch(() => ({}));
      console.error("Delete calendar event error:", JSON.stringify(error));
      return { success: false, error: error.error?.message || "Failed to delete calendar event" };
    }

    return { success: true };
  } catch (error) {
    console.error("Delete calendar event error:", error);
    return { success: false, error: "Failed to delete calendar event" };
  }
}
