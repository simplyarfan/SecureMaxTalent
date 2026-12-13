/**
 * Who runs an interview. The person scheduling it, unless they pick someone
 * else on their team, such as the hiring manager.
 */
import prisma from "@/lib/db";

export interface Interviewer {
  id: string;
  fullName: string;
}

/**
 * Returns the chosen interviewer, the scheduler when none was chosen,
 * or null when the choice isn't an active member of the same company.
 */
export async function resolveInterviewer(
  requested: unknown,
  scheduler: { id: string; fullName: string; companyId: string }
): Promise<Interviewer | null> {
  if (typeof requested !== "string" || !requested || requested === scheduler.id) {
    return { id: scheduler.id, fullName: scheduler.fullName };
  }
  return prisma.user.findFirst({
    where: { id: requested, companyId: scheduler.companyId, isActive: true },
    select: { id: true, fullName: true },
  });
}
