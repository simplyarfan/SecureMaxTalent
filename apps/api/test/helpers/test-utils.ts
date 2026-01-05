/**
 * Test Utilities and Fixtures
 *
 * Provides reusable utilities for integration tests including:
 * - Mock data factories
 * - Database cleanup helpers
 * - Authentication helpers
 * - Common test patterns
 */

/**
 * Generate random email for testing
 */
export function generateTestEmail(prefix = 'test'): string {
  return `${prefix}.${Date.now()}.${Math.random().toString(36).substring(7)}@example.com`;
}

/**
 * Generate random UUID (for testing invalid UUIDs)
 */
export function generateRandomUUID(): string {
  return '00000000-0000-0000-0000-000000000000';
}

/**
 * Mock User Factory
 */
export interface MockUserOptions {
  email?: string;
  password?: string;
  fullName?: string;
  role?: 'ADMIN' | 'RECRUITER' | 'VIEWER';
  companyId?: string;
  isActive?: boolean;
}

export function createMockUser(options: MockUserOptions = {}) {
  return {
    email: options.email || generateTestEmail('user'),
    password: options.password || 'TestPass123',
    fullName: options.fullName || 'Test User',
    role: options.role || 'RECRUITER',
    companyId: options.companyId || undefined,
    isActive: options.isActive ?? true,
  };
}

/**
 * Mock Job Factory
 */
export interface MockJobOptions {
  title?: string;
  description?: string;
  location?: string;
  department?: string;
  employmentType?: string;
  salaryMin?: number;
  salaryMax?: number;
  salaryCurrency?: string;
  requiredSkills?: string[];
  preferredSkills?: string[];
  requirements?: string[];
  benefits?: string[];
}

export function createMockJob(options: MockJobOptions = {}) {
  return {
    title: options.title || 'Software Engineer',
    description: options.description || 'We are looking for a talented software engineer to join our team...',
    location: options.location || 'San Francisco, CA',
    department: options.department || 'Engineering',
    employmentType: options.employmentType || 'FULL_TIME',
    salaryMin: options.salaryMin ?? 100000,
    salaryMax: options.salaryMax ?? 150000,
    salaryCurrency: options.salaryCurrency || 'USD',
    requiredSkills: options.requiredSkills || ['JavaScript', 'TypeScript'],
    preferredSkills: options.preferredSkills || ['React', 'Node.js'],
    requirements: options.requirements || ['3+ years experience'],
    benefits: options.benefits || ['Health insurance', '401k'],
  };
}

/**
 * Mock Candidate Factory
 */
export interface MockCandidateOptions {
  email?: string;
  fullName?: string;
  phone?: string;
  location?: string;
  currentCompany?: string;
  currentTitle?: string;
  yearsOfExperience?: number;
  skills?: string[];
}

export function createMockCandidate(options: MockCandidateOptions = {}) {
  return {
    email: options.email || generateTestEmail('candidate'),
    fullName: options.fullName || 'John Doe',
    phone: options.phone || '+1-555-0100',
    location: options.location || 'San Francisco, CA',
    currentCompany: options.currentCompany || 'Tech Corp',
    currentTitle: options.currentTitle || 'Software Engineer',
    yearsOfExperience: options.yearsOfExperience ?? 5,
    skills: options.skills || ['JavaScript', 'TypeScript', 'React'],
  };
}

/**
 * Mock Application Factory
 */
export interface MockApplicationOptions {
  jobId?: string;
  candidateId?: string;
  source?: string;
  coverLetter?: string;
}

export function createMockApplication(options: MockApplicationOptions) {
  if (!options.jobId || !options.candidateId) {
    throw new Error('jobId and candidateId are required for application');
  }

  return {
    jobId: options.jobId,
    candidateId: options.candidateId,
    source: options.source || 'DIRECT',
    coverLetter: options.coverLetter || 'I am very interested in this position...',
  };
}

/**
 * Test Data Sets
 */
export const TestData = {
  /**
   * Valid passwords for testing
   */
  validPasswords: [
    'ValidPass123',
    'SecurePassword1',
    'Test1234Pass',
    'MyP@ssw0rd',
  ],

  /**
   * Invalid passwords (for validation testing)
   */
  invalidPasswords: [
    { value: 'short', reason: 'too short' },
    { value: 'nouppercase123', reason: 'no uppercase' },
    { value: 'NOLOWERCASE123', reason: 'no lowercase' },
    { value: 'NoNumbers', reason: 'no numbers' },
    { value: 'weak', reason: 'too weak overall' },
  ],

  /**
   * Valid emails
   */
  validEmails: [
    'user@example.com',
    'john.doe@company.co.uk',
    'test+tag@domain.org',
  ],

  /**
   * Invalid emails
   */
  invalidEmails: [
    'not-an-email',
    '@example.com',
    'user@',
    'user space@example.com',
  ],

  /**
   * Job statuses
   */
  jobStatuses: ['DRAFT', 'ACTIVE', 'CLOSED', 'ARCHIVED'],

  /**
   * Application statuses
   */
  applicationStatuses: [
    'NEW',
    'SCREENING',
    'INTERVIEW',
    'OFFER',
    'HIRED',
    'REJECTED',
    'WITHDRAWN',
    'HIRED_ELSEWHERE',
  ],

  /**
   * Employment types
   */
  employmentTypes: [
    'FULL_TIME',
    'PART_TIME',
    'CONTRACT',
    'TEMPORARY',
    'INTERNSHIP',
  ],
};

/**
 * Delay utility for async testing
 */
export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Extract JWT claims without verification (for testing)
 */
export function decodeJWT(token: string): Record<string, unknown> {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid JWT format');
  }
  return JSON.parse(Buffer.from(parts[1], 'base64').toString());
}

/**
 * Assert response has standard API format
 */
export function assertStandardResponse(
  response: { body: { success: boolean; data?: unknown; error?: unknown } },
  expectSuccess = true
) {
  expect(response.body.success).toBe(expectSuccess);
  if (expectSuccess) {
    expect(response.body.data).toBeDefined();
  } else {
    expect(response.body.error).toBeDefined();
  }
}

/**
 * Assert pagination metadata
 */
export function assertPaginationMetadata(pagination: {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage?: boolean;
  hasPreviousPage?: boolean;
}) {
  expect(pagination.page).toBeGreaterThan(0);
  expect(pagination.limit).toBeGreaterThan(0);
  expect(pagination.total).toBeGreaterThanOrEqual(0);
  expect(pagination.totalPages).toBeGreaterThanOrEqual(0);
}

/**
 * Assert company isolation
 */
export function assertCompanyIsolation(
  items: { companyId: string }[],
  expectedCompanyId: string
) {
  items.forEach((item) => {
    expect(item.companyId).toBe(expectedCompanyId);
  });
}

/**
 * Assert no sensitive data exposed
 */
export function assertNoSensitiveData(
  data: Record<string, unknown>,
  sensitiveFields = ['passwordHash', 'resetToken', 'microsoftRefreshToken', 'ssn']
) {
  sensitiveFields.forEach((field) => {
    expect(data[field]).toBeUndefined();
  });
}

/**
 * Common error codes
 */
export const ErrorCodes = {
  // Authentication
  AUTH_INVALID_CREDENTIALS: 'AUTH_INVALID_CREDENTIALS',
  AUTH_ACCOUNT_DISABLED: 'AUTH_ACCOUNT_DISABLED',
  AUTH_TOKEN_INVALID: 'AUTH_TOKEN_INVALID',
  AUTH_REFRESH_TOKEN_INVALID: 'AUTH_REFRESH_TOKEN_INVALID',
  AUTH_INSUFFICIENT_ROLE: 'AUTH_INSUFFICIENT_ROLE',
  AUTH_COMPANY_MISMATCH: 'AUTH_COMPANY_MISMATCH',

  // Resources
  RES_DUPLICATE_EMAIL: 'RES_DUPLICATE_EMAIL',
  RES_JOB_NOT_FOUND: 'RES_JOB_NOT_FOUND',
  RES_CANDIDATE_NOT_FOUND: 'RES_CANDIDATE_NOT_FOUND',
  RES_APPLICATION_NOT_FOUND: 'RES_APPLICATION_NOT_FOUND',

  // Validation
  VAL_SALARY_RANGE: 'VAL_SALARY_RANGE',

  // Business Logic
  BIZ_JOB_INCOMPLETE: 'BIZ_JOB_INCOMPLETE',
  BIZ_INVALID_STATUS_TRANSITION: 'BIZ_INVALID_STATUS_TRANSITION',

  // System
  SYS_INTERNAL_ERROR: 'SYS_INTERNAL_ERROR',
};

/**
 * Test status transitions helper
 */
export const StatusTransitions = {
  application: {
    valid: {
      NEW: ['SCREENING', 'REJECTED', 'WITHDRAWN'],
      SCREENING: ['INTERVIEW', 'REJECTED', 'WITHDRAWN'],
      INTERVIEW: ['OFFER', 'REJECTED', 'WITHDRAWN'],
      OFFER: ['HIRED', 'REJECTED', 'WITHDRAWN'],
      HIRED: ['HIRED_ELSEWHERE'],
      REJECTED: [],
      WITHDRAWN: [],
      HIRED_ELSEWHERE: [],
    },
    invalid: {
      NEW: ['INTERVIEW', 'OFFER', 'HIRED'],
      SCREENING: ['OFFER', 'HIRED', 'NEW'],
      INTERVIEW: ['HIRED', 'NEW', 'SCREENING'],
      OFFER: ['NEW', 'SCREENING', 'INTERVIEW'],
      HIRED: ['NEW', 'SCREENING', 'INTERVIEW', 'OFFER', 'REJECTED', 'WITHDRAWN'],
      REJECTED: ['NEW', 'SCREENING', 'INTERVIEW', 'OFFER', 'HIRED', 'WITHDRAWN'],
      WITHDRAWN: ['NEW', 'SCREENING', 'INTERVIEW', 'OFFER', 'HIRED', 'REJECTED'],
    },
  },
};
