import prisma from "./db";
import { encrypt, decrypt } from "./encryption";

// ============================================
// Configuration
// ============================================

const MICROSOFT_CLIENT_ID = process.env.MICROSOFT_CLIENT_ID || "";
const MICROSOFT_CLIENT_SECRET = process.env.MICROSOFT_CLIENT_SECRET || "";
const MICROSOFT_TENANT_ID = process.env.MICROSOFT_TENANT_ID || "common";
const REDIRECT_URI = process.env.NEXT_PUBLIC_APP_URL
  ? `${process.env.NEXT_PUBLIC_APP_URL}/api/auth/microsoft/callback`
  : "http://localhost:3001/api/auth/microsoft/callback";

// Microsoft Graph API endpoints
const AUTHORITY_URL = `https://login.microsoftonline.com/${MICROSOFT_TENANT_ID}`;
const GRAPH_API_URL = "https://graph.microsoft.com/v1.0";

// Scopes for email sending/reading and calendar access
// Must match exactly what's configured in Azure AD app registration
// offline_access is required to get refresh tokens
const SCOPES = [
  "offline_access",
  "User.Read",
  "Mail.Read",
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

    // Log full response for debugging
    // /me/onlineMeetings returns: { id, joinUrl, joinWebUrl, subject, startDateTime, endDateTime, ... }
    console.log("Teams meeting created successfully. Response:", JSON.stringify({
      id: data.id,
      joinUrl: data.joinUrl,
      joinWebUrl: data.joinWebUrl,
      subject: data.subject,
    }, null, 2));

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
    console.log("Updating Teams meeting:", meetingId, JSON.stringify(updatePayload, null, 2));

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

    console.log("Teams meeting updated successfully");
    return { success: true };
  } catch (error) {
    console.error("Update meeting error:", error);
    return { success: false, error: `Failed to update meeting: ${error instanceof Error ? error.message : 'Unknown error'}` };
  }
}

/**
 * Cancel a Teams meeting
 */
export async function cancelTeamsMeeting(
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
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (!response.ok && response.status !== 204) {
      const error = await response.json();
      return { success: false, error: error.error?.message || "Failed to cancel meeting" };
    }

    return { success: true };
  } catch (error) {
    console.error("Cancel meeting error:", error);
    return { success: false, error: "Failed to cancel meeting" };
  }
}

// ============================================
// Calendar Events (for automatic sync to attendees)
// ============================================

export interface CalendarEventOptions {
  subject: string;
  startDateTime: string; // ISO 8601 format
  endDateTime: string; // ISO 8601 format
  attendees: string[];
  description?: string;
  location?: string;
  teamsJoinUrl?: string; // Include Teams meeting link in body
}

export interface CalendarEventInfo {
  id: string;
  subject: string;
  startDateTime: string;
  endDateTime: string;
  webLink: string;
  onlineMeetingUrl?: string;
}

/**
 * Create a calendar event with attendees - automatically syncs to attendees' calendars
 * Uses /me/events endpoint which DOES send meeting invitations to attendees
 * This is the preferred method when you want automatic calendar sync
 */
export async function createCalendarEvent(
  userId: string,
  options: CalendarEventOptions
): Promise<{ success: boolean; event?: CalendarEventInfo; error?: string }> {
  const accessToken = await getValidAccessToken(userId);
  if (!accessToken) {
    return { success: false, error: "Microsoft account not connected or token expired" };
  }

  // Build description with Teams link if provided
  let body = options.description || "";
  if (options.teamsJoinUrl) {
    body += `\n\nJoin Microsoft Teams Meeting:\n${options.teamsJoinUrl}`;
  }

  const eventPayload = {
    subject: options.subject,
    body: {
      contentType: "HTML",
      content: body.replace(/\n/g, "<br>"),
    },
    start: {
      dateTime: options.startDateTime,
      timeZone: "UTC",
    },
    end: {
      dateTime: options.endDateTime,
      timeZone: "UTC",
    },
    attendees: options.attendees.map((email) => ({
      emailAddress: { address: email },
      type: "required",
    })),
    isOnlineMeeting: true,
    onlineMeetingProvider: "teamsForBusiness",
    allowNewTimeProposals: true,
    responseRequested: true,
  };

  // Add location if provided
  if (options.location) {
    Object.assign(eventPayload, {
      location: { displayName: options.location },
    });
  }

  try {
    console.log("Creating calendar event:", JSON.stringify({
      subject: options.subject,
      start: options.startDateTime,
      end: options.endDateTime,
      attendees: options.attendees,
    }, null, 2));

    // Use Prefer header to SUPPRESS Microsoft's automatic invitation emails
    // This way the calendar event syncs to attendees but only OUR custom email is sent
    const response = await fetch(`${GRAPH_API_URL}/me/events`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
        "Prefer": "outlook.body-content-type=\"text\", outlook.send-invitation=false",
      },
      body: JSON.stringify(eventPayload),
    });

    if (!response.ok) {
      const error = await response.json();
      console.error("Create calendar event error:", JSON.stringify(error, null, 2));
      return {
        success: false,
        error: error.error?.message || "Failed to create calendar event",
      };
    }

    const data = await response.json();

    console.log("Calendar event created successfully:", JSON.stringify({
      id: data.id,
      subject: data.subject,
      webLink: data.webLink,
      onlineMeeting: data.onlineMeeting?.joinUrl,
    }, null, 2));

    return {
      success: true,
      event: {
        id: data.id,
        subject: data.subject,
        startDateTime: data.start?.dateTime,
        endDateTime: data.end?.dateTime,
        webLink: data.webLink,
        onlineMeetingUrl: data.onlineMeeting?.joinUrl,
      },
    };
  } catch (error) {
    console.error("Create calendar event error:", error);
    return {
      success: false,
      error: `Failed to create calendar event: ${error instanceof Error ? error.message : "Unknown error"}`,
    };
  }
}

/**
 * Update a calendar event - automatically propagates changes to attendees' calendars
 * Uses /me/events/{eventId} PATCH endpoint
 * This is the key function for automatic rescheduling that syncs to attendees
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

  // Build update payload - only include fields that are provided
  const updatePayload: Record<string, unknown> = {};

  if (options.subject) {
    updatePayload.subject = options.subject;
  }

  if (options.description) {
    let body = options.description;
    if (options.teamsJoinUrl) {
      body += `\n\nJoin Microsoft Teams Meeting:\n${options.teamsJoinUrl}`;
    }
    updatePayload.body = {
      contentType: "HTML",
      content: body.replace(/\n/g, "<br>"),
    };
  }

  if (options.startDateTime) {
    updatePayload.start = {
      dateTime: options.startDateTime,
      timeZone: "UTC",
    };
  }

  if (options.endDateTime) {
    updatePayload.end = {
      dateTime: options.endDateTime,
      timeZone: "UTC",
    };
  }

  if (options.attendees) {
    updatePayload.attendees = options.attendees.map((email) => ({
      emailAddress: { address: email },
      type: "required",
    }));
  }

  if (options.location) {
    updatePayload.location = { displayName: options.location };
  }

  try {
    console.log("Updating calendar event:", eventId, JSON.stringify(updatePayload, null, 2));

    // Use Prefer header to SUPPRESS Microsoft's automatic update notification emails
    // This way the calendar event syncs to attendees but only OUR custom reschedule email is sent
    const response = await fetch(`${GRAPH_API_URL}/me/events/${eventId}`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
        "Prefer": "outlook.body-content-type=\"text\", outlook.send-updates=false",
      },
      body: JSON.stringify(updatePayload),
    });

    if (!response.ok) {
      const error = await response.json();
      console.error("Update calendar event error:", JSON.stringify(error, null, 2));
      return {
        success: false,
        error: error.error?.message || "Failed to update calendar event",
      };
    }

    console.log("Calendar event updated successfully - changes will sync to attendees");
    return { success: true };
  } catch (error) {
    console.error("Update calendar event error:", error);
    return {
      success: false,
      error: `Failed to update calendar event: ${error instanceof Error ? error.message : "Unknown error"}`,
    };
  }
}

/**
 * Delete/cancel a calendar event - notifies attendees of cancellation
 */
export async function deleteCalendarEvent(
  userId: string,
  eventId: string,
  suppressEmail: boolean = false
): Promise<{ success: boolean; error?: string }> {
  const accessToken = await getValidAccessToken(userId);
  if (!accessToken) {
    return { success: false, error: "Microsoft account not connected or token expired" };
  }

  try {
    console.log("Deleting calendar event:", eventId, suppressEmail ? "(without notification)" : "(with notification)");

    // Build headers - optionally suppress cancellation email notification
    const headers: Record<string, string> = {
      Authorization: `Bearer ${accessToken}`,
    };

    // Use Prefer header to suppress cancellation emails when requested
    // This removes the event from calendars without sending notification emails
    if (suppressEmail) {
      headers["Prefer"] = "outlook.send-meeting-cancel=false";
    }

    const response = await fetch(`${GRAPH_API_URL}/me/events/${eventId}`, {
      method: "DELETE",
      headers,
    });

    if (!response.ok && response.status !== 204) {
      const error = await response.json();
      console.error("Delete calendar event error:", JSON.stringify(error, null, 2));
      return {
        success: false,
        error: error.error?.message || "Failed to delete calendar event",
      };
    }

    console.log("Calendar event deleted successfully", suppressEmail ? "- NO notification sent" : "- attendees notified");
    return { success: true };
  } catch (error) {
    console.error("Delete calendar event error:", error);
    return {
      success: false,
      error: `Failed to delete calendar event: ${error instanceof Error ? error.message : "Unknown error"}`,
    };
  }
}

// ============================================
// Test Connection
// ============================================

/**
 * Test if user's Microsoft connection is working
 */
export async function testMicrosoftConnection(
  userId: string
): Promise<{ success: boolean; email?: string; error?: string }> {
  const accessToken = await getValidAccessToken(userId);
  if (!accessToken) {
    return { success: false, error: "Microsoft account not connected or token expired" };
  }

  try {
    const response = await fetch(`${GRAPH_API_URL}/me`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (!response.ok) {
      return { success: false, error: "Failed to verify Microsoft connection" };
    }

    const data = await response.json();
    return {
      success: true,
      email: data.mail || data.userPrincipalName,
    };
  } catch (error) {
    return { success: false, error: "Failed to connect to Microsoft" };
  }
}

// ============================================
// Email Reading (for conversation threads)
// ============================================

export interface EmailMessage {
  id: string;
  conversationId: string;
  subject: string;
  bodyPreview: string;
  body: {
    contentType: string;
    content: string;
  };
  from: {
    emailAddress: {
      name: string;
      address: string;
    };
  };
  toRecipients: Array<{
    emailAddress: {
      name: string;
      address: string;
    };
  }>;
  ccRecipients?: Array<{
    emailAddress: {
      name: string;
      address: string;
    };
  }>;
  receivedDateTime: string;
  sentDateTime: string;
  isRead: boolean;
  hasAttachments: boolean;
  internetMessageId?: string;
}

/**
 * Get email conversation with a specific email address
 * Searches both sent and received messages
 */
export async function getEmailConversation(
  userId: string,
  candidateEmail: string,
  limit: number = 20 // Reduced from 50 for faster initial load
): Promise<{ success: boolean; messages?: EmailMessage[]; error?: string }> {
  const accessToken = await getValidAccessToken(userId);
  if (!accessToken) {
    return { success: false, error: "Microsoft account not connected or token expired" };
  }

  try {
    // Use $search to find emails to/from the candidate email
    // $search is more flexible and doesn't have issues with lambda expressions
    const searchQuery = `"${candidateEmail}"`;
    const select = "id,conversationId,subject,bodyPreview,body,from,toRecipients,ccRecipients,receivedDateTime,sentDateTime,isRead,hasAttachments,internetMessageId";

    const response = await fetch(
      `${GRAPH_API_URL}/me/messages?$search=${encodeURIComponent(searchQuery)}&$select=${select}&$top=${limit}`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
          // Required header for $search on messages
          "ConsistencyLevel": "eventual",
        },
      }
    );

    if (!response.ok) {
      const error = await response.json();
      console.error("Get email conversation error:", error);
      return {
        success: false,
        error: error.error?.message || "Failed to fetch email conversation",
      };
    }

    const data = await response.json();

    // Filter the results to ensure they are actually to/from the candidate
    // (search might return emails that just mention the email in body)
    const filteredMessages = (data.value || []).filter((msg: EmailMessage) => {
      const fromEmail = msg.from?.emailAddress?.address?.toLowerCase();
      const toEmails = msg.toRecipients?.map(r => r.emailAddress.address.toLowerCase()) || [];
      const candidateLower = candidateEmail.toLowerCase();

      return fromEmail === candidateLower || toEmails.includes(candidateLower);
    });

    // Sort by date descending (search doesn't guarantee order)
    filteredMessages.sort((a: EmailMessage, b: EmailMessage) => {
      const dateA = new Date(a.receivedDateTime || a.sentDateTime || 0);
      const dateB = new Date(b.receivedDateTime || b.sentDateTime || 0);
      return dateB.getTime() - dateA.getTime();
    });

    return {
      success: true,
      messages: filteredMessages,
    };
  } catch (error) {
    console.error("Get email conversation error:", error);
    return { success: false, error: "Failed to fetch email conversation" };
  }
}

/**
 * Reply to an email
 */
export async function replyToEmail(
  userId: string,
  messageId: string,
  htmlBody: string,
  replyAll: boolean = false
): Promise<{ success: boolean; error?: string }> {
  const accessToken = await getValidAccessToken(userId);
  if (!accessToken) {
    return { success: false, error: "Microsoft account not connected or token expired" };
  }

  const endpoint = replyAll ? "replyAll" : "reply";

  try {
    const response = await fetch(
      `${GRAPH_API_URL}/me/messages/${messageId}/${endpoint}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message: {
            body: {
              contentType: "HTML",
              content: htmlBody,
            },
          },
        }),
      }
    );

    if (!response.ok) {
      const error = await response.json();
      console.error("Reply to email error:", error);
      return {
        success: false,
        error: error.error?.message || "Failed to send reply",
      };
    }

    return { success: true };
  } catch (error) {
    console.error("Reply to email error:", error);
    return { success: false, error: "Failed to send reply" };
  }
}

/**
 * Get a single email message by ID
 */
export async function getEmailMessage(
  userId: string,
  messageId: string
): Promise<{ success: boolean; message?: EmailMessage; error?: string }> {
  const accessToken = await getValidAccessToken(userId);
  if (!accessToken) {
    return { success: false, error: "Microsoft account not connected or token expired" };
  }

  try {
    const response = await fetch(
      `${GRAPH_API_URL}/me/messages/${messageId}`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
      }
    );

    if (!response.ok) {
      const error = await response.json();
      return {
        success: false,
        error: error.error?.message || "Failed to fetch email",
      };
    }

    const message = await response.json();
    return { success: true, message };
  } catch (error) {
    console.error("Get email message error:", error);
    return { success: false, error: "Failed to fetch email" };
  }
}
