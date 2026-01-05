/**
 * Database Client
 *
 * Re-exports from shared @apex-talent/utils/db package.
 * This file is kept for backwards compatibility with existing imports.
 *
 * @deprecated Import directly from '@apex-talent/utils/db' instead
 */

export { prisma, prisma as default } from "@apex-talent/utils/db";
export type { PrismaClient } from "@apex-talent/utils/db";
