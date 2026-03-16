import { NextResponse } from "next/server";

interface PaginationInfo {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

/**
 * Standardized API success response
 */
export function apiSuccess<T>(data: T, status = 200) {
  return NextResponse.json({ success: true, data }, { status });
}

/**
 * Standardized API success response with pagination
 */
export function apiPaginatedSuccess<T>(
  data: T,
  pagination: PaginationInfo,
  status = 200
) {
  return NextResponse.json({ success: true, data, pagination }, { status });
}

/**
 * Standardized API error response
 */
export function apiError(error: string, status = 500) {
  return NextResponse.json({ success: false, error }, { status });
}

/**
 * Common error responses
 */
export const ApiErrors = {
  unauthorized: () => apiError("Unauthorized", 401),
  forbidden: () => apiError("Forbidden", 403),
  notFound: (resource = "Resource") => apiError(`${resource} not found`, 404),
  badRequest: (message: string) => apiError(message, 400),
  conflict: (message: string) => apiError(message, 409),
  tooManyRequests: (retryAfter = 900) =>
    NextResponse.json(
      { success: false, error: "Too many attempts. Please try again later." },
      { status: 429, headers: { "Retry-After": String(retryAfter) } }
    ),
  internal: (message = "Internal server error") => apiError(message, 500),
} as const;
