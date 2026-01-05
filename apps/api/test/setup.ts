/**
 * Jest Setup for API Tests
 *
 * This file runs before each test file and sets up:
 * - Environment variables
 * - Database mocking
 * - Global test utilities
 */

// Mock environment variables
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-jwt-secret-at-least-32-characters-long';
process.env.PORTAL_JWT_SECRET = 'test-portal-secret-at-least-32-chars';
process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';

// Mock Prisma client
jest.mock('@apex-talent/database', () => ({
  prisma: {
    user: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      count: jest.fn(),
    },
    candidate: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      count: jest.fn(),
    },
    job: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      count: jest.fn(),
    },
    application: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      count: jest.fn(),
    },
    company: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    $transaction: jest.fn((fn) => fn({
      user: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      activity: {
        create: jest.fn(),
      },
    })),
  },
}));

// Global test utilities
global.createMockUser = (overrides = {}) => ({
  id: 'user-123',
  email: 'test@example.com',
  fullName: 'Test User',
  role: 'RECRUITER',
  companyId: 'company-123',
  isActive: true,
  emailVerified: true,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

global.createMockCandidate = (overrides = {}) => ({
  id: 'candidate-123',
  email: 'candidate@example.com',
  fullName: 'Test Candidate',
  phone: '+1234567890',
  companyId: 'company-123',
  status: 'ACTIVE',
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

global.createMockJob = (overrides = {}) => ({
  id: 'job-123',
  title: 'Software Engineer',
  description: 'Test job description',
  companyId: 'company-123',
  status: 'OPEN',
  employmentType: 'FULL_TIME',
  createdById: 'user-123',
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

// Type declarations for global utilities
declare global {
  function createMockUser(overrides?: Record<string, unknown>): Record<string, unknown>;
  function createMockCandidate(overrides?: Record<string, unknown>): Record<string, unknown>;
  function createMockJob(overrides?: Record<string, unknown>): Record<string, unknown>;
}

// Clear all mocks before each test
beforeEach(() => {
  jest.clearAllMocks();
});

// Suppress console during tests (optional)
// beforeAll(() => {
//   jest.spyOn(console, 'log').mockImplementation(() => {});
//   jest.spyOn(console, 'error').mockImplementation(() => {});
// });

export {};
