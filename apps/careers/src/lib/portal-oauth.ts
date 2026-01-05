// OAuth Configuration and Utilities for Candidate Portal

// OAuth Provider Configuration
export const oauthConfig = {
  google: {
    clientId: process.env.GOOGLE_CLIENT_ID || "",
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
    authUrl: "https://accounts.google.com/o/oauth2/v2/auth",
    tokenUrl: "https://oauth2.googleapis.com/token",
    userInfoUrl: "https://www.googleapis.com/oauth2/v2/userinfo",
    scopes: ["openid", "email", "profile"],
  },
  microsoft: {
    clientId: process.env.MICROSOFT_CLIENT_ID || "",
    clientSecret: process.env.MICROSOFT_CLIENT_SECRET || "",
    authUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
    tokenUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/token",
    userInfoUrl: "https://graph.microsoft.com/v1.0/me",
    scopes: ["openid", "email", "profile", "User.Read"],
  },
};

export type OAuthProvider = "google" | "microsoft";

// Get redirect URI based on environment
export function getRedirectUri(provider: OAuthProvider): string {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  return `${baseUrl}/api/portal/auth/oauth/${provider}/callback`;
}

// Generate OAuth authorization URL
export function getAuthorizationUrl(provider: OAuthProvider, state: string): string {
  const config = oauthConfig[provider];
  const redirectUri = getRedirectUri(provider);

  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: config.scopes.join(" "),
    state,
    ...(provider === "google" && { access_type: "offline", prompt: "consent" }),
    ...(provider === "microsoft" && { response_mode: "query" }),
  });

  return `${config.authUrl}?${params.toString()}`;
}

// Exchange authorization code for tokens
export async function exchangeCodeForTokens(
  provider: OAuthProvider,
  code: string
): Promise<{ accessToken: string; idToken?: string }> {
  const config = oauthConfig[provider];
  const redirectUri = getRedirectUri(provider);

  const params = new URLSearchParams({
    client_id: config.clientId,
    client_secret: config.clientSecret,
    code,
    grant_type: "authorization_code",
    redirect_uri: redirectUri,
  });

  const response = await fetch(config.tokenUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: params.toString(),
  });

  if (!response.ok) {
    const error = await response.text();
    console.error(`OAuth token exchange failed for ${provider}:`, error);
    throw new Error(`Failed to exchange code for tokens: ${error}`);
  }

  const data = await response.json();
  return {
    accessToken: data.access_token,
    idToken: data.id_token,
  };
}

// Fetch user info from OAuth provider
export interface OAuthUserInfo {
  id: string;
  email: string;
  name: string;
  picture?: string;
}

export async function fetchUserInfo(
  provider: OAuthProvider,
  accessToken: string
): Promise<OAuthUserInfo> {
  const config = oauthConfig[provider];

  const response = await fetch(config.userInfoUrl, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    const error = await response.text();
    console.error(`Failed to fetch user info from ${provider}:`, error);
    throw new Error(`Failed to fetch user info: ${error}`);
  }

  const data = await response.json();

  // Normalize user info across providers
  if (provider === "google") {
    return {
      id: data.id,
      email: data.email,
      name: data.name,
      picture: data.picture,
    };
  } else if (provider === "microsoft") {
    return {
      id: data.id,
      email: data.mail || data.userPrincipalName,
      name: data.displayName,
      picture: undefined, // Microsoft requires separate API call for photo
    };
  }

  throw new Error(`Unknown provider: ${provider}`);
}

// Generate a random state token for CSRF protection
export function generateStateToken(): string {
  return crypto.randomUUID();
}

// Check if OAuth is configured for a provider
export function isOAuthConfigured(provider: OAuthProvider): boolean {
  const config = oauthConfig[provider];
  return !!(config.clientId && config.clientSecret);
}
