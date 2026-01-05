/**
 * OAuth Configuration and Utilities for Candidate Portal (Careers App)
 *
 * Re-exports shared OAuth module with careers app base URL.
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

// Careers app base URL
const CAREERS_BASE_URL = process.env.NEXT_PUBLIC_CAREERS_URL || "http://localhost:3001";

/**
 * Get redirect URI for OAuth callback (careers app)
 */
export function getRedirectUri(provider: OAuthProvider): string {
  return sharedGetRedirectUri(provider, CAREERS_BASE_URL);
}

/**
 * Generate OAuth authorization URL (careers app)
 */
export function getAuthorizationUrl(provider: OAuthProvider, state: string): string {
  return sharedGetAuthorizationUrl(provider, state, CAREERS_BASE_URL);
}

/**
 * Exchange authorization code for tokens (careers app)
 */
export async function exchangeCodeForTokens(
  provider: OAuthProvider,
  code: string
): Promise<{ accessToken: string; idToken?: string; refreshToken?: string }> {
  return sharedExchangeCodeForTokens(provider, code, CAREERS_BASE_URL);
}
