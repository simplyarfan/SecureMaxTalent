/**
 * Vitest Setup for Careers App Tests
 *
 * This file runs before each test file and sets up:
 * - DOM testing utilities
 * - Mock environment variables
 * - Next.js mocks
 */

import '@testing-library/jest-dom/vitest';
import { vi, beforeEach, afterEach } from 'vitest';

// Mock environment variables
process.env.NODE_ENV = 'test';
process.env.PORTAL_JWT_SECRET = 'test-portal-secret-at-least-32-chars';
process.env.NEXT_PUBLIC_CAREERS_URL = 'http://localhost:3001';
process.env.NEXT_PUBLIC_APP_URL = 'http://localhost:3000';

// Mock Next.js router
vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
    refresh: vi.fn(),
    prefetch: vi.fn(),
  }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
  redirect: vi.fn(),
  notFound: vi.fn(),
}));

// Mock Next.js headers/cookies
vi.mock('next/headers', () => ({
  cookies: vi.fn(() => ({
    get: vi.fn(),
    set: vi.fn(),
    delete: vi.fn(),
    getAll: vi.fn(() => []),
    has: vi.fn(() => false),
  })),
  headers: vi.fn(() => new Headers()),
}));

// Mock @apex-talent/auth package
vi.mock('@apex-talent/auth', () => ({
  createJWT: vi.fn().mockResolvedValue('mock-jwt-token'),
  verifyJWT: vi.fn(),
  hashPassword: vi.fn().mockResolvedValue('hashed_password'),
  verifyPassword: vi.fn().mockResolvedValue(true),
  validatePassword: vi.fn().mockReturnValue({ valid: true }),
  validateEmail: vi.fn().mockReturnValue(true),
  generateSecureToken: vi.fn().mockReturnValue('mock-secure-token'),
  PORTAL_AUTH_COOKIE: {
    name: 'portal_session',
    httpOnly: true,
    secure: false,
    sameSite: 'lax',
    path: '/',
    maxAge: 604800,
  },
  validateJWTSecret: vi.fn().mockReturnValue('test-secret-at-least-32-characters'),
}));

// Mock fetch globally
global.fetch = vi.fn();

// Mock window.matchMedia
if (typeof window !== 'undefined') Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn().mockImplementation(query => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});

// Mock IntersectionObserver
global.IntersectionObserver = vi.fn().mockImplementation(() => ({
  observe: vi.fn(),
  unobserve: vi.fn(),
  disconnect: vi.fn(),
}));

// Mock ResizeObserver
global.ResizeObserver = vi.fn().mockImplementation(() => ({
  observe: vi.fn(),
  unobserve: vi.fn(),
  disconnect: vi.fn(),
}));

// Clear mocks between tests
beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.restoreAllMocks();
});

// Test utilities
export const createMockApiResponse = <T>(data: T, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: vi.fn().mockResolvedValue(data),
  text: vi.fn().mockResolvedValue(JSON.stringify(data)),
});

export const mockFetch = (response: unknown, status = 200) => {
  (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
    createMockApiResponse(response, status)
  );
};

export const mockFetchError = (message: string) => {
  (global.fetch as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
    new Error(message)
  );
};

// Mock candidate account for portal tests
export const createMockCandidateAccount = (overrides = {}) => ({
  id: 'account-123',
  email: 'candidate@example.com',
  fullName: 'Test Candidate',
  phone: '+1234567890',
  avatarUrl: null,
  isEmailVerified: true,
  createdAt: new Date().toISOString(),
  location: 'New York, NY',
  linkedinUrl: null,
  portfolioUrl: null,
  summary: 'Experienced developer',
  currentTitle: 'Software Engineer',
  currentCompany: 'Tech Corp',
  experienceYears: 5,
  skills: ['JavaScript', 'React', 'Node.js'],
  resumeUrl: null,
  resumeFileName: null,
  ...overrides,
});

// Mock job listing for careers portal
export const createMockJobListing = (overrides = {}) => ({
  id: 'job-123',
  title: 'Software Engineer',
  description: 'We are looking for a talented software engineer...',
  department: 'Engineering',
  location: 'New York, NY',
  employmentType: 'FULL_TIME',
  salaryMin: 80000,
  salaryMax: 120000,
  requirements: ['3+ years experience', 'React expertise'],
  benefits: ['Health insurance', '401k'],
  status: 'OPEN',
  createdAt: new Date().toISOString(),
  company: {
    id: 'company-123',
    name: 'Tech Corp',
    logo: null,
  },
  ...overrides,
});
