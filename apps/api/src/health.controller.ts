import { Controller, Get } from "@nestjs/common";
import { ApiTags, ApiOperation, ApiResponse } from "@nestjs/swagger";

/**
 * Health check controller for load balancers and container orchestration
 *
 * This endpoint is NOT protected by JWT authentication to allow
 * external health checks from load balancers and orchestrators.
 */
@ApiTags("Health")
@Controller("health")
export class HealthController {
  /**
   * Basic health check endpoint
   *
   * Returns 200 OK when the application is healthy
   */
  @Get()
  @ApiOperation({ summary: "Health check", description: "Returns application health status" })
  @ApiResponse({ status: 200, description: "Application is healthy" })
  check() {
    return {
      success: true,
      data: {
        status: "healthy",
        timestamp: new Date().toISOString(),
        service: "SecureMax Talent API",
        version: process.env.npm_package_version || "1.0.0",
        uptime: process.uptime(),
        environment: process.env.NODE_ENV || "development",
      },
    };
  }

  /**
   * Liveness probe for Kubernetes/Docker
   *
   * Simple check that the application is running
   */
  @Get("live")
  @ApiOperation({ summary: "Liveness probe", description: "Simple check that the application is running" })
  @ApiResponse({ status: 200, description: "Application is alive" })
  liveness() {
    return {
      status: "ok",
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Readiness probe for Kubernetes/Docker
   *
   * Check that the application is ready to receive traffic
   */
  @Get("ready")
  @ApiOperation({ summary: "Readiness probe", description: "Check that the application is ready to receive traffic" })
  @ApiResponse({ status: 200, description: "Application is ready" })
  readiness() {
    return {
      status: "ready",
      timestamp: new Date().toISOString(),
    };
  }
}
