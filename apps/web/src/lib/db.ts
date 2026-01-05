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
    // Only log errors - query logging adds significant overhead
    log: ["error"],
    // Datasource configuration is handled by DATABASE_URL
    // Neon's pooler endpoint (-pooler suffix) handles connection pooling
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
