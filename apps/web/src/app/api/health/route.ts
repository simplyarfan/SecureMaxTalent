import { NextResponse } from 'next/server';

/**
 * Health check endpoint for load balancers and container orchestration
 *
 * Returns:
 * - 200 OK when the application is healthy
 * - 503 Service Unavailable when unhealthy
 */
export async function GET() {
  const health = {
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    environment: process.env.NODE_ENV || 'development',
    version: process.env.npm_package_version || '1.0.0',
  };

  try {
    // Basic health check - if we can respond, we're healthy
    return NextResponse.json(health, { status: 200 });
  } catch {
    return NextResponse.json(
      {
        status: 'unhealthy',
        timestamp: new Date().toISOString(),
        error: 'Health check failed',
      },
      { status: 503 }
    );
  }
}

// Disable caching for health checks
export const dynamic = 'force-dynamic';
export const revalidate = 0;
