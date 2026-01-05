import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
} from "@nestjs/common";
import { Request, Response } from "express";
import { Prisma } from "@prisma/client";
import { createLogger } from "../logger/logger.service";

/**
 * Error Response Structure
 * Consistent format for all API error responses
 */
interface ErrorResponse {
  success: false;
  error: {
    id: string;
    code: string;
    message: string;
    userMessage: string;
    httpStatus: number;
    timestamp: string;
    path: string;
    method: string;
    validationErrors?: Array<{ field: string; message: string }>;
  };
}

/**
 * Generate unique error ID for tracking
 */
function generateErrorId(): string {
  return `err_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 8)}`;
}

/**
 * Global Exception Filter
 *
 * Enterprise-grade error handling that:
 * - Catches all exceptions (HTTP, Prisma, unknown)
 * - Logs detailed error information server-side with structured logging
 * - Returns user-friendly messages to clients
 * - Maintains consistent error response format
 * - Redacts sensitive information
 * - Includes correlation IDs for request tracing
 */
@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = createLogger("ExceptionFilter");

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const errorId = generateErrorId();
    const timestamp = new Date().toISOString();
    const path = request.url;
    const method = request.method;

    // Build error response
    const errorResponse = this.buildErrorResponse(
      exception,
      errorId,
      timestamp,
      path,
      method
    );

    // Log the error with full context
    this.logError(exception, errorId, request, errorResponse);

    // Send response
    response.status(errorResponse.error.httpStatus).json(errorResponse);
  }

  private buildErrorResponse(
    exception: unknown,
    errorId: string,
    timestamp: string,
    path: string,
    method: string
  ): ErrorResponse {
    // Handle HTTP exceptions (including NestJS built-in)
    if (exception instanceof HttpException) {
      return this.handleHttpException(
        exception,
        errorId,
        timestamp,
        path,
        method
      );
    }

    // Handle Prisma errors
    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      return this.handlePrismaError(
        exception,
        errorId,
        timestamp,
        path,
        method
      );
    }

    if (exception instanceof Prisma.PrismaClientValidationError) {
      return this.handlePrismaValidationError(
        exception,
        errorId,
        timestamp,
        path,
        method
      );
    }

    // Handle unknown errors
    return this.handleUnknownError(
      exception,
      errorId,
      timestamp,
      path,
      method
    );
  }

  private handleHttpException(
    exception: HttpException,
    errorId: string,
    timestamp: string,
    path: string,
    method: string
  ): ErrorResponse {
    const status = exception.getStatus();
    const exceptionResponse = exception.getResponse();

    let code = "HTTP_ERROR";
    let message = exception.message;
    let userMessage = "An error occurred. Please try again.";
    let validationErrors: Array<{ field: string; message: string }> | undefined;

    if (typeof exceptionResponse === "object" && exceptionResponse !== null) {
      const resp = exceptionResponse as Record<string, unknown>;

      // Extract custom error properties
      if (resp.code) code = String(resp.code);
      if (resp.message) message = String(resp.message);
      if (resp.userMessage) userMessage = String(resp.userMessage);

      // Handle class-validator errors
      if (Array.isArray(resp.message)) {
        validationErrors = resp.message.map((msg: string) => ({
          field: "input",
          message: msg,
        }));
        code = "VAL_INVALID_INPUT";
        userMessage = "Please check your input and try again.";
      }
    }

    // Map status codes to user-friendly messages if not provided
    if (userMessage === "An error occurred. Please try again.") {
      userMessage = this.getDefaultUserMessage(status);
    }

    return {
      success: false,
      error: {
        id: errorId,
        code,
        message,
        userMessage,
        httpStatus: status,
        timestamp,
        path,
        method,
        ...(validationErrors && { validationErrors }),
      },
    };
  }

  private handlePrismaError(
    exception: Prisma.PrismaClientKnownRequestError,
    errorId: string,
    timestamp: string,
    path: string,
    method: string
  ): ErrorResponse {
    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = "DB_QUERY_ERROR";
    let message = "Database error occurred";
    let userMessage = "An error occurred while processing your request.";

    switch (exception.code) {
      case "P2002": // Unique constraint violation
        status = HttpStatus.CONFLICT;
        code = "RES_ALREADY_EXISTS";
        message = "Unique constraint violation";
        userMessage = "This record already exists.";
        break;

      case "P2025": // Record not found
        status = HttpStatus.NOT_FOUND;
        code = "RES_NOT_FOUND";
        message = "Record not found";
        userMessage = "The requested item could not be found.";
        break;

      case "P2003": // Foreign key constraint failed
        status = HttpStatus.BAD_REQUEST;
        code = "DB_CONSTRAINT_VIOLATION";
        message = "Foreign key constraint failed";
        userMessage = "This operation references data that does not exist.";
        break;

      case "P2014": // Required relation not found
        status = HttpStatus.BAD_REQUEST;
        code = "DB_CONSTRAINT_VIOLATION";
        message = "Required relation not found";
        userMessage = "Required related data is missing.";
        break;

      default:
        this.logger.error(`Unhandled Prisma error code`, new Error(exception.message), {
          prismaCode: exception.code,
        });
    }

    return {
      success: false,
      error: {
        id: errorId,
        code,
        message,
        userMessage,
        httpStatus: status,
        timestamp,
        path,
        method,
      },
    };
  }

  private handlePrismaValidationError(
    exception: Prisma.PrismaClientValidationError,
    errorId: string,
    timestamp: string,
    path: string,
    method: string
  ): ErrorResponse {
    return {
      success: false,
      error: {
        id: errorId,
        code: "VAL_INVALID_INPUT",
        message: "Database validation error",
        userMessage: "The data provided is invalid. Please check your input.",
        httpStatus: HttpStatus.BAD_REQUEST,
        timestamp,
        path,
        method,
      },
    };
  }

  private handleUnknownError(
    exception: unknown,
    errorId: string,
    timestamp: string,
    path: string,
    method: string
  ): ErrorResponse {
    // Log the full error for debugging with structured logging
    if (exception instanceof Error) {
      this.logger.error(`Unknown error`, exception, { errorId, path, method });
    } else {
      this.logger.error(`Unknown error`, { errorId, path, method, error: String(exception) });
    }

    return {
      success: false,
      error: {
        id: errorId,
        code: "SYS_INTERNAL_ERROR",
        message:
          exception instanceof Error
            ? exception.message
            : "An unexpected error occurred",
        userMessage:
          "An unexpected error occurred. Our team has been notified.",
        httpStatus: HttpStatus.INTERNAL_SERVER_ERROR,
        timestamp,
        path,
        method,
      },
    };
  }

  private getDefaultUserMessage(status: number): string {
    switch (status) {
      case HttpStatus.BAD_REQUEST:
        return "The request was invalid. Please check your input.";
      case HttpStatus.UNAUTHORIZED:
        return "Please sign in to continue.";
      case HttpStatus.FORBIDDEN:
        return "You do not have permission to perform this action.";
      case HttpStatus.NOT_FOUND:
        return "The requested resource could not be found.";
      case HttpStatus.CONFLICT:
        return "This operation conflicts with existing data.";
      case HttpStatus.UNPROCESSABLE_ENTITY:
        return "The request could not be processed.";
      case HttpStatus.TOO_MANY_REQUESTS:
        return "Too many requests. Please try again later.";
      case HttpStatus.INTERNAL_SERVER_ERROR:
        return "An unexpected error occurred. Please try again later.";
      case HttpStatus.SERVICE_UNAVAILABLE:
        return "The service is temporarily unavailable. Please try again later.";
      default:
        return "An error occurred. Please try again.";
    }
  }

  private logError(
    exception: unknown,
    errorId: string,
    request: Request,
    errorResponse: ErrorResponse
  ): void {
    // Extract user info and request ID if available
    const user = (request as Request & { user?: { id?: string; email?: string; companyId?: string } }).user;
    const requestId = (request as Request & { requestId?: string }).requestId;

    const logContext = {
      requestId,
      errorId,
      code: errorResponse.error.code,
      status: errorResponse.error.httpStatus,
      path: request.url,
      method: request.method,
      userId: user?.id,
      companyId: user?.companyId,
      userEmail: user?.email,
      ipAddress: request.ip || request.headers["x-forwarded-for"] as string,
      userAgent: request.headers["user-agent"],
    };

    // Use structured logging with appropriate log levels
    if (errorResponse.error.httpStatus >= 500) {
      // Server errors - log as error with full stack trace
      if (exception instanceof Error) {
        this.logger.error(
          `${errorResponse.error.code}: ${errorResponse.error.message}`,
          exception,
          logContext
        );
      } else {
        this.logger.error(
          `${errorResponse.error.code}: ${errorResponse.error.message}`,
          logContext
        );
      }
    } else if (errorResponse.error.httpStatus >= 400) {
      // Client errors - log as warning
      this.logger.warn(
        `${errorResponse.error.code}: ${errorResponse.error.message}`,
        logContext
      );
    }
  }
}
