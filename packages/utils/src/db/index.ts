/**
 * Shared Database Client
 *
 * Provides a singleton Prisma client optimized for serverless environments.
 * Handles connection pooling, graceful shutdown, and hot reloading in development.
 *
 * @module @apex-talent/utils/db
 */

import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

/**
 * Prisma client with optimized configuration for Neon serverless
 * - Connection pooling is handled by Neon's pooler endpoint
 * - Logging configured for development debugging
 * - Connection limit optimized for serverless
 */
export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development"
      ? ["error", "warn"]
      : ["error"],
  });

// Prevent multiple instances in development (hot reloading)
if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

// Graceful shutdown handling
if (process.env.NODE_ENV === "production") {
  process.on("beforeExit", async () => {
    await prisma.$disconnect();
  });
}

export default prisma;

// Re-export PrismaClient type for type-only imports
export type { PrismaClient };
