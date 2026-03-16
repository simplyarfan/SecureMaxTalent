import prisma from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * Lightweight endpoint to warm up the Neon DB connection pool.
 * Called by the login page on mount so that by the time the user
 * submits credentials, the DB connection is already established.
 */
export async function GET() {
  try {
    await prisma.$queryRawUnsafe("SELECT 1");
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false }, { status: 500 });
  }
}
