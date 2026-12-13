/** Who can approve jobs. Kept apart from job-approvals so pages can use it without server code. */

/** Roles that approve, reject and directly publish jobs. */
export const JOB_APPROVER_ROLES = ["ADMIN", "HIRING_MANAGER"] as const;

export function canApproveJobs(role: string): boolean {
  return (JOB_APPROVER_ROLES as readonly string[]).includes(role);
}
