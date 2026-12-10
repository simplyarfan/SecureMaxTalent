import prisma from "./db";
import { encrypt, decrypt } from "./encryption";
import { memDelete } from "./memory-cache";
import { cacheGet, cacheSet } from "./redis";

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

// Scopes for email, calendar and Teams access.
// Mail.Read lets candidate replies to an email sent from the app show up under it.
// Each must also be listed under API permissions in the Azure app registration
// offline_access is required to get refresh tokens
const SCOPES = [
  "offline_access",
  "User.Read",
  "Mail.Send",
  "Mail.Read",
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

    // sendMail doesn't return the message id; getThreadMessages finds it in Sent Items when needed
    return { success: true };
  } catch (error) {
    console.error("Send email error:", error);
    return { success: false, error: "Failed to send email" };
  }
}

// ============================================
// Email threads: replies to emails sent from the app
// ============================================

const IMMUTABLE_ID = 'IdType="ImmutableId"';
const CONVERSATION_TTL_SECONDS = 30 * 24 * 60 * 60;
const THREAD_MESSAGE_LIMIT = 50;

export interface ThreadMessage {
  id: string;
  subject: string;
  fromAddress: string;
  fromName: string;
  sentAt: string;
  bodyHtml: string;
  bodyPreview: string;
  isRead: boolean;
  hasAttachments: boolean;
}

export type ThreadResult =
  | { ok: true; messages: ThreadMessage[] }
  | { ok: false; reason: "not-connected" | "no-permission" | "not-found" | "error" };

interface GraphMessage {
  id: string;
  subject?: string;
  from?: { emailAddress?: { address?: string; name?: string } };
  sentDateTime?: string;
  receivedDateTime?: string;
  body?: { contentType?: string; content?: string };
  /** Only what this message added, without the quoted history */
  uniqueBody?: { contentType?: string; content?: string };
  bodyPreview?: string;
  isRead?: boolean;
  isDraft?: boolean;
  hasAttachments?: boolean;
}

async function graphGet<T>(accessToken: string, path: string): Promise<{ status: number; data: T | null }> {
  const res = await fetch(`${GRAPH_API_URL}${path}`, {
    headers: { Authorization: `Bearer ${accessToken}`, Prefer: `${IMMUTABLE_ID}, outlook.body-content-type="html"` },
  });
  if (!res.ok) return { status: res.status, data: null };
  return { status: res.status, data: (await res.json()) as T };
}

/** What we know about an email sent from the app, to find it again in Sent Items. */
export interface SentEmailRef {
  /** Our own id for it, used as the cache key */
  key: string;
  subject: string;
  recipient: string;
  sentAt: Date;
}

const SENT_MATCH_WINDOW_MS = 10 * 60 * 1000;

/** Finds the Outlook conversation an email sent from the app belongs to. */
async function findConversation(accessToken: string, ref: SentEmailRef): Promise<{ status: number; conversationId: string | null; sentId: string | null }> {
  const from = new Date(ref.sentAt.getTime() - SENT_MATCH_WINDOW_MS).toISOString();
  const to = new Date(ref.sentAt.getTime() + SENT_MATCH_WINDOW_MS).toISOString();
  const filter = encodeURIComponent(`sentDateTime ge ${from} and sentDateTime le ${to}`);
  const res = await graphGet<{ value: { id: string; subject?: string; conversationId?: string; toRecipients?: { emailAddress?: { address?: string } }[] }[] }>(
    accessToken,
    `/me/mailFolders/sentitems/messages?$filter=${filter}&$select=id,subject,conversationId,toRecipients&$top=${THREAD_MESSAGE_LIMIT}`
  );
  if (!res.data) return { status: res.status, conversationId: null, sentId: null };
  const recipient = ref.recipient.toLowerCase();
  const subject = ref.subject.trim().toLowerCase();
  const match = res.data.value.find(
    (m) =>
      (m.subject ?? "").trim().toLowerCase() === subject &&
      (m.toRecipients ?? []).some((r) => (r.emailAddress?.address ?? "").toLowerCase() === recipient)
  );
  return { status: res.status, conversationId: match?.conversationId ?? null, sentId: match?.id ?? null };
}

/**
 * Every other message in the same Outlook conversation as an email the user sent from the app:
 * the candidate's replies and anything the user answered from Outlook. Oldest first.
 */
export async function getThreadMessages(userId: string, ref: SentEmailRef): Promise<ThreadResult> {
  const accessToken = await getValidAccessToken(userId);
  if (!accessToken) return { ok: false, reason: "not-connected" };

  const convKey = `graph_conv:${ref.key}`;
  let found = await cacheGet<{ conversationId: string; sentId: string }>(convKey);
  if (!found) {
    const lookup = await findConversation(accessToken, ref);
    if (lookup.status === 401 || lookup.status === 403) return { ok: false, reason: "no-permission" };
    if (!lookup.conversationId || !lookup.sentId) return { ok: false, reason: lookup.status === 200 ? "not-found" : "error" };
    found = { conversationId: lookup.conversationId, sentId: lookup.sentId };
    await cacheSet(convKey, found, CONVERSATION_TTL_SECONDS);
  }

  const filter = encodeURIComponent(`conversationId eq '${found.conversationId.replace(/'/g, "''")}'`);
  const select = "id,subject,from,sentDateTime,receivedDateTime,uniqueBody,bodyPreview,isRead,isDraft,hasAttachments";
  const list = await graphGet<{ value: GraphMessage[] }>(
    accessToken,
    `/me/messages?$filter=${filter}&$select=${select}&$top=${THREAD_MESSAGE_LIMIT}`
  );
  if (list.status === 401 || list.status === 403) return { ok: false, reason: "no-permission" };
  if (!list.data) return { ok: false, reason: "error" };

  const sentId = found.sentId;
  const messages = list.data.value
    .filter((m) => m.id !== sentId && !m.isDraft)
    .map((m) => ({
      id: m.id,
      subject: m.subject ?? "",
      fromAddress: (m.from?.emailAddress?.address ?? "").toLowerCase(),
      fromName: m.from?.emailAddress?.name ?? m.from?.emailAddress?.address ?? "",
      sentAt: m.sentDateTime ?? m.receivedDateTime ?? new Date(0).toISOString(),
      bodyHtml: m.uniqueBody?.content ?? m.body?.content ?? "",
      bodyPreview: m.bodyPreview ?? "",
      isRead: m.isRead ?? true,
      hasAttachments: m.hasAttachments ?? false,
    }))
    .sort((a, b) => a.sentAt.localeCompare(b.sentAt));
  return { ok: true, messages };
}

/** Replies inside the same Outlook conversation, so the candidate sees one thread. */
export async function replyToMessage(
  userId: string,
  messageId: string,
  htmlComment: string
): Promise<{ success: boolean; error?: string }> {
  const accessToken = await getValidAccessToken(userId);
  if (!accessToken) return { success: false, error: "Microsoft account not connected or token expired" };
  try {
    const res = await fetch(`${GRAPH_API_URL}/me/messages/${encodeURIComponent(messageId)}/reply`, {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json", Prefer: IMMUTABLE_ID },
      body: JSON.stringify({ comment: htmlComment }),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({}));
      console.error("Reply error:", error);
      return { success: false, error: error.error?.message || "Failed to send the reply" };
    }
    return { success: true };
  } catch (error) {
    console.error("Reply error:", error);
    return { success: false, error: "Failed to send the reply" };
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

// ============================================
// Reading the interviewer's own calendar
// ============================================

/** One meeting on someone's calendar, enough to see when they're busy. */
export interface BusyBlock {
  subject: string;
  /** ISO, UTC */
  start: string;
  end: string;
  isAllDay: boolean;
  /** Outlook's free/busy state: free, tentative, busy, oof, workingElsewhere */
  showAs: string;
}

export type CalendarDayResult =
  | { ok: true; events: BusyBlock[] }
  | { ok: false; reason: "not-connected" | "error" };

const MAX_CALENDAR_EVENTS = 100;

interface GraphCalendarEvent {
  subject?: string;
  isAllDay?: boolean;
  isCancelled?: boolean;
  showAs?: string;
  start: { dateTime: string; timeZone: string };
  end: { dateTime: string; timeZone: string };
}

/**
 * The user's meetings between two times, from their Outlook calendar.
 * Times come back in UTC (we ask for it), so the browser can show them in local time.
 */
export async function getCalendarEvents(userId: string, from: Date, to: Date): Promise<CalendarDayResult> {
  const accessToken = await getValidAccessToken(userId);
  if (!accessToken) return { ok: false, reason: "not-connected" };

  const params = new URLSearchParams({
    startDateTime: from.toISOString(),
    endDateTime: to.toISOString(),
    $select: "subject,start,end,isAllDay,isCancelled,showAs",
    $orderby: "start/dateTime",
    $top: String(MAX_CALENDAR_EVENTS),
  });
  try {
    const res = await fetch(`${GRAPH_API_URL}/me/calendarView?${params.toString()}`, {
      headers: { Authorization: `Bearer ${accessToken}`, Prefer: 'outlook.timezone="UTC"' },
    });
    if (!res.ok) {
      console.error("Calendar read failed:", res.status);
      return { ok: false, reason: "error" };
    }
    const json = (await res.json()) as { value?: GraphCalendarEvent[] };
    const toIso = (dt: string) => new Date(/[zZ]|[+-]\d\d:\d\d$/.test(dt) ? dt : `${dt}Z`).toISOString();
    const events = (json.value ?? [])
      .filter((e) => !e.isCancelled)
      .map((e) => ({
        subject: e.subject?.trim() || "Busy",
        start: toIso(e.start.dateTime),
        end: toIso(e.end.dateTime),
        isAllDay: !!e.isAllDay,
        showAs: e.showAs ?? "busy",
      }));
    return { ok: true, events };
  } catch (error) {
    console.error("Calendar read failed:", error);
    return { ok: false, reason: "error" };
  }
}
