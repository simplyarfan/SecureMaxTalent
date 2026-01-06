import { describe, it, expect, vi, beforeEach } from 'vitest';

/**
 * Portal Authentication Tests
 *
 * Note: Testing the @apex-talent/auth package functions directly is not needed
 * here as they should have their own tests in the auth package.
 * These tests focus on the portal-auth module behavior.
 */

// Mock db - this is specific to this test file
vi.mock('./db', () => ({
  default: {
    candidateAccount: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    candidate: {
      findMany: vi.fn(),
    },
    application: {
      findMany: vi.fn(),
    },
  },
}));

describe('Portal Authentication Configuration', () => {
  it('should have PORTAL_JWT_SECRET environment variable set in tests', () => {
    expect(process.env.PORTAL_JWT_SECRET).toBeDefined();
    expect(process.env.PORTAL_JWT_SECRET!.length).toBeGreaterThan(20);
  });

  it('should have NEXT_PUBLIC_CAREERS_URL environment variable set', () => {
    expect(process.env.NEXT_PUBLIC_CAREERS_URL).toBeDefined();
  });
});

describe('Session Management', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('getSession', () => {
    it('should return null when no cookie exists', async () => {
      const { cookies } = await import('next/headers');
      const mockCookies = vi.mocked(cookies);
      mockCookies.mockResolvedValue({
        get: vi.fn().mockReturnValue(undefined),
        set: vi.fn(),
        delete: vi.fn(),
        getAll: vi.fn().mockReturnValue([]),
        has: vi.fn().mockReturnValue(false),
      } as unknown as Awaited<ReturnType<typeof cookies>>);

      const { getSession } = await import('./portal-auth');
      const session = await getSession();

      expect(session).toBeNull();
    });
  });

  describe('destroySession', () => {
    it('should delete the session cookie', async () => {
      const deleteFn = vi.fn();
      const { cookies } = await import('next/headers');
      const mockCookies = vi.mocked(cookies);

      mockCookies.mockResolvedValue({
        get: vi.fn(),
        set: vi.fn(),
        delete: deleteFn,
        getAll: vi.fn().mockReturnValue([]),
        has: vi.fn().mockReturnValue(false),
      } as unknown as Awaited<ReturnType<typeof cookies>>);

      const { destroySession } = await import('./portal-auth');
      await destroySession();

      expect(deleteFn).toHaveBeenCalledWith('portal_session');
    });
  });
});
