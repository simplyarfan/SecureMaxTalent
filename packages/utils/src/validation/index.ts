/**
 * Enterprise Validation Utilities
 *
 * Provides Zod schemas and validation helpers for consistent
 * input validation across the application.
 */

import { z } from 'zod';

// ============================================
// Common Schemas
// ============================================

/** UUID schema */
export const uuidSchema = z.string().uuid('Invalid ID format');

/** Email schema with normalization */
export const emailSchema = z
  .string()
  .email('Invalid email address')
  .max(254, 'Email is too long')
  .transform((email) => email.toLowerCase().trim());

/** Password schema with strength requirements */
export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
  .regex(/[0-9]/, 'Password must contain at least one number');

/** Strong password schema (includes special characters) */
export const strongPasswordSchema = passwordSchema.regex(
  /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/,
  'Password must contain at least one special character'
);

/** Phone number schema (flexible international format) */
export const phoneSchema = z
  .string()
  .regex(
    /^\+?[1-9]\d{1,14}$/,
    'Invalid phone number format'
  )
  .optional()
  .nullable();

/** URL schema */
export const urlSchema = z.string().url('Invalid URL').optional().nullable();

/** Non-empty string schema */
export const nonEmptyStringSchema = z.string().min(1, 'This field is required');

/** Name schema (for full names) */
export const nameSchema = z
  .string()
  .min(2, 'Name must be at least 2 characters')
  .max(100, 'Name is too long')
  .regex(/^[\p{L}\s'-]+$/u, 'Name contains invalid characters');

// ============================================
// Pagination Schemas
// ============================================

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sortBy: z.string().optional(),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

export type PaginationParams = z.infer<typeof paginationSchema>;

export const paginatedResponseSchema = <T extends z.ZodTypeAny>(itemSchema: T) =>
  z.object({
    data: z.array(itemSchema),
    pagination: z.object({
      page: z.number(),
      limit: z.number(),
      total: z.number(),
      totalPages: z.number(),
      hasNext: z.boolean(),
      hasPrevious: z.boolean(),
    }),
  });

// ============================================
// Auth Schemas
// ============================================

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required'),
});

export const registerSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  fullName: nameSchema,
  companyId: uuidSchema.optional(),
});

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export const resetPasswordSchema = z.object({
  token: z.string().min(1, 'Token is required'),
  password: passwordSchema,
  confirmPassword: z.string(),
}).refine((data) => data.password === data.confirmPassword, {
  message: 'Passwords do not match',
  path: ['confirmPassword'],
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: passwordSchema,
  confirmPassword: z.string(),
}).refine((data) => data.newPassword === data.confirmPassword, {
  message: 'Passwords do not match',
  path: ['confirmPassword'],
});

// ============================================
// User Schemas
// ============================================

export const userRoleSchema = z.enum(['ADMIN', 'RECRUITER', 'HIRING_MANAGER', 'INTERVIEWER']);

export const updateUserSchema = z.object({
  fullName: nameSchema.optional(),
  phone: phoneSchema,
  avatarUrl: urlSchema,
});

// ============================================
// Job Schemas
// ============================================

export const jobStatusSchema = z.enum(['DRAFT', 'ACTIVE', 'PAUSED', 'ARCHIVED']);
export const employmentTypeSchema = z.enum(['FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERNSHIP', 'TEMPORARY']);
export const jobVisibilitySchema = z.enum(['PUBLIC', 'PRIVATE', 'INTERNAL']);

const baseJobSchema = z.object({
  title: z.string().min(3, 'Title must be at least 3 characters').max(200),
  description: z.string().min(50, 'Description must be at least 50 characters'),
  location: z.string().min(2, 'Location is required'),
  employmentType: employmentTypeSchema.default('FULL_TIME'),
  salaryMin: z.coerce.number().int().min(0).optional().nullable(),
  salaryMax: z.coerce.number().int().min(0).optional().nullable(),
  salaryCurrency: z.string().length(3).default('USD'),
  department: z.string().max(100).optional().nullable(),
  requirements: z.array(z.string()).default([]),
  benefits: z.array(z.string()).default([]),
  requiredSkills: z.array(z.string()).default([]),
  preferredSkills: z.array(z.string()).default([]),
  visibility: jobVisibilitySchema.default('PRIVATE'),
});

export const createJobSchema = baseJobSchema.refine(
  (data) => !data.salaryMin || !data.salaryMax || data.salaryMin <= data.salaryMax,
  {
    message: 'Minimum salary cannot be greater than maximum salary',
    path: ['salaryMin'],
  }
);

export const updateJobSchema = baseJobSchema.partial().extend({
  status: jobStatusSchema.optional(),
});

// ============================================
// Candidate Schemas
// ============================================

export const createCandidateSchema = z.object({
  email: emailSchema,
  fullName: nameSchema,
  phone: phoneSchema,
  location: z.string().max(200).optional().nullable(),
  linkedinUrl: urlSchema,
  portfolioUrl: urlSchema,
  skills: z.array(z.string()).default([]),
  experienceYears: z.coerce.number().int().min(0).max(50).optional().nullable(),
  currentTitle: z.string().max(100).optional().nullable(),
  currentCompany: z.string().max(100).optional().nullable(),
  source: z.string().max(50).optional().nullable(),
  summary: z.string().max(2000).optional().nullable(),
});

export const updateCandidateSchema = createCandidateSchema.partial();

// ============================================
// Application Schemas
// ============================================

export const applicationStatusSchema = z.enum([
  'NEW',
  'SCREENING',
  'INTERVIEW',
  'OFFER',
  'HIRED',
  'REJECTED',
  'WITHDRAWN',
  'HIRED_ELSEWHERE',
]);

export const applicationSourceSchema = z.enum([
  'DIRECT',
  'RECRUITER',
  'REFERRAL',
  'LINKEDIN',
  'INDEED',
  'JOB_BOARD',
  'GUEST',
]);

export const createApplicationSchema = z.object({
  jobId: uuidSchema,
  candidateId: uuidSchema.optional(),
  source: applicationSourceSchema.default('RECRUITER'),
  coverLetter: z.string().max(5000).optional().nullable(),
  expectedSalary: z.string().max(50).optional().nullable(),
  noticePeriod: z.string().max(50).optional().nullable(),
});

export const updateApplicationStatusSchema = z.object({
  status: applicationStatusSchema,
  notes: z.string().max(2000).optional(),
});

// ============================================
// Interview Schemas
// ============================================

export const interviewTypeSchema = z.enum([
  'PHONE_SCREEN',
  'VIDEO',
  'ONSITE',
  'TECHNICAL',
  'CULTURE_FIT',
  'FINAL',
]);

export const interviewStatusSchema = z.enum([
  'SCHEDULED',
  'COMPLETED',
  'CANCELLED',
  'NO_SHOW',
]);

export const scheduleInterviewSchema = z.object({
  applicationId: uuidSchema,
  interviewerId: uuidSchema,
  type: interviewTypeSchema.default('VIDEO'),
  scheduledAt: z.coerce.date().refine(
    (date) => date > new Date(),
    'Interview must be scheduled in the future'
  ),
  durationMinutes: z.coerce.number().int().min(15).max(480).default(60),
  location: z.string().max(500).optional().nullable(),
  meetingUrl: urlSchema,
  notes: z.string().max(2000).optional().nullable(),
});

export const updateInterviewSchema = z.object({
  status: interviewStatusSchema.optional(),
  feedback: z.record(z.unknown()).optional(),
  rating: z.coerce.number().int().min(1).max(5).optional().nullable(),
  notes: z.string().max(5000).optional().nullable(),
});

// ============================================
// Note Schemas
// ============================================

export const createNoteSchema = z.object({
  content: z.string().min(1, 'Note content is required').max(5000),
  isPrivate: z.boolean().default(false),
});

// ============================================
// File Upload Schemas
// ============================================

export const fileUploadSchema = z.object({
  fileName: z.string().min(1).max(255),
  fileType: z.string().max(100),
  fileSize: z.number().int().min(1).max(10 * 1024 * 1024), // 10MB max
});

// ============================================
// Search & Filter Schemas
// ============================================

export const searchSchema = z.object({
  q: z.string().max(500).optional(),
  ...paginationSchema.shape,
});

export const candidateFilterSchema = searchSchema.extend({
  skills: z.array(z.string()).optional(),
  experienceMin: z.coerce.number().int().min(0).optional(),
  experienceMax: z.coerce.number().int().max(50).optional(),
  location: z.string().optional(),
  source: z.string().optional(),
});

export const jobFilterSchema = searchSchema.extend({
  status: jobStatusSchema.optional(),
  department: z.string().optional(),
  employmentType: employmentTypeSchema.optional(),
  location: z.string().optional(),
});

export const applicationFilterSchema = searchSchema.extend({
  status: applicationStatusSchema.optional(),
  jobId: uuidSchema.optional(),
  candidateId: uuidSchema.optional(),
  dateFrom: z.coerce.date().optional(),
  dateTo: z.coerce.date().optional(),
});

// ============================================
// Validation Helpers
// ============================================

/**
 * Safely parse data with a Zod schema
 * Returns { success: true, data } or { success: false, errors }
 */
export function safeValidate<T extends z.ZodTypeAny>(
  schema: T,
  data: unknown
): { success: true; data: z.infer<T> } | { success: false; errors: z.ZodError } {
  const result = schema.safeParse(data);
  if (result.success) {
    return { success: true, data: result.data };
  }
  return { success: false, errors: result.error };
}

/**
 * Format Zod errors into user-friendly messages
 */
export function formatZodErrors(error: z.ZodError): Array<{ field: string; message: string }> {
  return error.errors.map((err) => ({
    field: err.path.join('.'),
    message: err.message,
  }));
}

/**
 * Validate and return data or throw ValidationAppError
 */
export function validateOrThrow<T extends z.ZodTypeAny>(
  schema: T,
  data: unknown
): z.infer<T> {
  const result = schema.safeParse(data);
  if (!result.success) {
    const errors = formatZodErrors(result.error);
    const error = new Error(`Validation failed: ${errors.map((e) => e.message).join(', ')}`);
    (error as Error & { validationErrors: typeof errors }).validationErrors = errors;
    throw error;
  }
  return result.data;
}

// ============================================
// Type Exports
// ============================================

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type CreateJobInput = z.infer<typeof createJobSchema>;
export type UpdateJobInput = z.infer<typeof updateJobSchema>;
export type CreateCandidateInput = z.infer<typeof createCandidateSchema>;
export type UpdateCandidateInput = z.infer<typeof updateCandidateSchema>;
export type CreateApplicationInput = z.infer<typeof createApplicationSchema>;
export type ScheduleInterviewInput = z.infer<typeof scheduleInterviewSchema>;
export type CreateNoteInput = z.infer<typeof createNoteSchema>;
