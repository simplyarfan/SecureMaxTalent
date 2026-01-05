/**
 * OAuth Utilities for Candidate Portal
 *
 * Provides OAuth authentication with Google and Microsoft.
 *
 * @module @apex-talent/utils/oauth
 *
 * @example
 * import {
 *   getAuthorizationUrl,
 *   exchangeCodeForTokens,
 *   fetchUserInfo,
 *   createOAuthConfig,
 * } from '@apex-talent/utils/oauth';
 *
 * const url = getAuthorizationUrl('google', state, baseUrl);
 */

// ============================================
// Types
// ============================================

export type OAuthProvider = "google" | "microsoft";

export interface OAuthProviderConfig {
  clientId: string;
  clientSecret: string;
  authUrl: string;
  tokenUrl: string;
  userInfoUrl: string;
  scopes: string[];
}

export interface OAuthUserInfo {
  id: string;
  email: string;
  name: string;
  picture?: string;
}

export interface OAuthTokens {
  accessToken: string;
  idToken?: string;
  refreshToken?: string;
}

// ============================================
// OAuth Provider Configuration
// ============================================

/**
 * Default OAuth provider configurations
 */
export const oauthProviderDefaults: Record<OAuthProvider, Omit<OAuthProviderConfig, 'clientId' | 'clientSecret'>> = {
  google: {
    authUrl: "https://accounts.google.com/o/oauth2/v2/auth",
    tokenUrl: "https://oauth2.googleapis.com/token",
    userInfoUrl: "https://www.googleapis.com/oauth2/v2/userinfo",
    scopes: ["openid", "email", "profile"],
  },
  microsoft: {
    authUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
    tokenUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/token",
    userInfoUrl: "https://graph.microsoft.com/v1.0/me",
    scopes: ["openid", "email", "profile", "User.Read"],
  },
};

/**
 * Create OAuth configuration from environment variables
 */
export function createOAuthConfig(): Record<OAuthProvider, OAuthProviderConfig> {
  return {
    google: {
      ...oauthProviderDefaults.google,
      clientId: process.env.GOOGLE_CLIENT_ID || "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
    },
    microsoft: {
      ...oauthProviderDefaults.microsoft,
      clientId: process.env.MICROSOFT_CLIENT_ID || "",
      clientSecret: process.env.MICROSOFT_CLIENT_SECRET || "",
    },
  };
}

/**
 * Get OAuth configuration (cached)
 */
let _oauthConfig: Record<OAuthProvider, OAuthProviderConfig> | null = null;

export function getOAuthConfig(): Record<OAuthProvider, OAuthProviderConfig> {
  if (!_oauthConfig) {
    _oauthConfig = createOAuthConfig();
  }
  return _oauthConfig;
}

// For backwards compatibility
export const oauthConfig = getOAuthConfig();

// ============================================
// OAuth URL Helpers
// ============================================

/**
 * Get redirect URI for OAuth callback
 *
 * @param provider - OAuth provider
 * @param baseUrl - Base URL of the application (required for correct redirect)
 */
export function getRedirectUri(provider: OAuthProvider, baseUrl?: string): string {
  const url = baseUrl || process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_CAREERS_URL || "http://localhost:3000";
  return `${url}/api/portal/auth/oauth/${provider}/callback`;
}

/**
 * Generate OAuth authorization URL
 *
 * @param provider - OAuth provider
 * @param state - CSRF state token
 * @param baseUrl - Base URL for redirect (defaults to env var)
 */
export function getAuthorizationUrl(
  provider: OAuthProvider,
  state: string,
  baseUrl?: string
): string {
  const config = getOAuthConfig()[provider];
  const redirectUri = getRedirectUri(provider, baseUrl);

  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: config.scopes.join(" "),
    state,
  });

  // Provider-specific parameters
  if (provider === "google") {
    params.set("access_type", "offline");
    params.set("prompt", "consent");
  } else if (provider === "microsoft") {
    params.set("response_mode", "query");
  }

  return `${config.authUrl}?${params.toString()}`;
}

// ============================================
// Token Exchange
// ============================================

/**
 * Exchange authorization code for tokens
 */
export async function exchangeCodeForTokens(
  provider: OAuthProvider,
  code: string,
  baseUrl?: string
): Promise<OAuthTokens> {
  const config = getOAuthConfig()[provider];
  const redirectUri = getRedirectUri(provider, baseUrl);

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

  const data = await response.json() as { access_token: string; id_token?: string; refresh_token?: string };
  return {
    accessToken: data.access_token,
    idToken: data.id_token,
    refreshToken: data.refresh_token,
  };
}

// ============================================
// User Info
// ============================================

/**
 * Fetch user info from OAuth provider
 */
export async function fetchUserInfo(
  provider: OAuthProvider,
  accessToken: string
): Promise<OAuthUserInfo> {
  const config = getOAuthConfig()[provider];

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

  const data = await response.json() as Record<string, string | undefined>;

  // Normalize user info across providers
  if (provider === "google") {
    return {
      id: data.id || "",
      email: data.email || "",
      name: data.name || "",
      picture: data.picture,
    };
  } else if (provider === "microsoft") {
    return {
      id: data.id || "",
      email: data.mail || data.userPrincipalName || "",
      name: data.displayName || "",
      picture: undefined, // Microsoft requires separate API call for photo
    };
  }

  throw new Error(`Unknown provider: ${provider}`);
}

// ============================================
// Utilities
// ============================================

/**
 * Generate a random state token for CSRF protection
 */
export function generateStateToken(): string {
  return crypto.randomUUID();
}

/**
 * Check if OAuth is configured for a provider
 */
export function isOAuthConfigured(provider: OAuthProvider): boolean {
  const config = getOAuthConfig()[provider];
  return !!(config.clientId && config.clientSecret);
}

/**
 * Get list of configured OAuth providers
 */
export function getConfiguredProviders(): OAuthProvider[] {
  const providers: OAuthProvider[] = ["google", "microsoft"];
  return providers.filter(isOAuthConfigured);
}
