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
 * Neon's serverless adapter talks to Neon over WebSockets. A regular Postgres
 * (local dev, the docker-compose database) has no WebSocket proxy, so it gets
 * Prisma's standard TCP driver instead.
 */
function isNeonDatabase(connectionString: string): boolean {
  try {
    return new URL(connectionString).hostname.endsWith(".neon.tech");
  } catch {
    return false;
  }
}

/**
 * Create the Prisma client
 * - Neon: serverless adapter over WebSockets (cuts connection time from ~300ms to ~50ms)
 * - Anything else: standard Prisma client
 */
function createPrismaClient(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL environment variable is required");
  }

  const log: ("error" | "warn")[] =
    process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"];

  if (!isNeonDatabase(connectionString)) {
    return new PrismaClient({ log });
  }

  const adapter = new PrismaNeon({ connectionString });
  return new PrismaClient({ adapter, log });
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
