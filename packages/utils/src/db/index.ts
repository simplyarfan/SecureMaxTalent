/**
 * Shared Database Client
 *
 * Uses Neon serverless adapter with WebSockets for fast connections (~50ms vs ~300ms TCP).
 * Provides a singleton Prisma client optimized for serverless environments.
 *
 * @module @apex-talent/utils/db
 */

import { PrismaClient } from "@prisma/client";
import { PrismaNeon } from "@prisma/adapter-neon";
import { neonConfig } from "@neondatabase/serverless";
import ws from "ws";

// Enable WebSocket connections for serverless (Node.js doesn't have native WebSocket)
neonConfig.webSocketConstructor = ws;

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

/**
 * Create Prisma client with Neon serverless adapter
 * - Uses WebSockets instead of TCP (cuts connection time from ~300ms to ~50ms)
 * - Connection pooling handled by Neon's pooler endpoint
 */
function createPrismaClient(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL environment variable is required");
  }

  const adapter = new PrismaNeon({ connectionString });

  return new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === "development"
      ? ["error", "warn"]
      : ["error"],
  });
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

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
