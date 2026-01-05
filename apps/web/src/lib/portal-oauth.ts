/**
 * OAuth Configuration and Utilities for Candidate Portal (Web App)
 *
 * Re-exports shared OAuth module with web app base URL.
 */

// Re-export all from shared package
export {
  type OAuthProvider,
  type OAuthProviderConfig,
  type OAuthUserInfo,
  type OAuthTokens,
  oauthProviderDefaults,
  createOAuthConfig,
  getOAuthConfig,
  oauthConfig,
  fetchUserInfo,
  generateStateToken,
  isOAuthConfigured,
  getConfiguredProviders,
} from "@apex-talent/utils/oauth";

import {
  getRedirectUri as sharedGetRedirectUri,
  getAuthorizationUrl as sharedGetAuthorizationUrl,
  exchangeCodeForTokens as sharedExchangeCodeForTokens,
  type OAuthProvider,
} from "@apex-talent/utils/oauth";

// Web app base URL
const WEB_BASE_URL = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

/**
 * Get redirect URI for OAuth callback (web app)
 */
export function getRedirectUri(provider: OAuthProvider): string {
  return sharedGetRedirectUri(provider, WEB_BASE_URL);
}

/**
 * Generate OAuth authorization URL (web app)
 */
export function getAuthorizationUrl(provider: OAuthProvider, state: string): string {
  return sharedGetAuthorizationUrl(provider, state, WEB_BASE_URL);
}

/**
 * Exchange authorization code for tokens (web app)
 */
export async function exchangeCodeForTokens(
  provider: OAuthProvider,
  code: string
): Promise<{ accessToken: string; idToken?: string; refreshToken?: string }> {
  return sharedExchangeCodeForTokens(provider, code, WEB_BASE_URL);
}
