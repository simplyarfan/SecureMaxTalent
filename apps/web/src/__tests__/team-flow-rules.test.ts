import { describe, expect, it } from "vitest";
import { canGiveInterviewFeedback } from "@/lib/scorecard";
import { canApproveJobs } from "@/lib/job-approval-roles";
import { isActivePath } from "@/components/layout/Sidebar";

describe("interview feedback rights", () => {
  it("lets the interviewer, hiring managers and admins give feedback", () => {
    expect(canGiveInterviewFeedback({ id: "u1", role: "RECRUITER" }, "u1")).toBe(true);
    expect(canGiveInterviewFeedback({ id: "u2", role: "HIRING_MANAGER" }, "u1")).toBe(true);
    expect(canGiveInterviewFeedback({ id: "u3", role: "ADMIN" }, "u1")).toBe(true);
  });

  it("keeps other recruiters out", () => {
    expect(canGiveInterviewFeedback({ id: "u4", role: "RECRUITER" }, "u1")).toBe(false);
  });
});

describe("job approvers", () => {
  it("are admins and hiring managers", () => {
    expect(canApproveJobs("ADMIN")).toBe(true);
    expect(canApproveJobs("HIRING_MANAGER")).toBe(true);
    expect(canApproveJobs("RECRUITER")).toBe(false);
  });
});

describe("sidebar highlighting", () => {
  it("lights up Approvals, not Jobs, on the approvals page", () => {
    expect(isActivePath("/dashboard/jobs/approvals", "/dashboard/jobs/approvals")).toBe(true);
    expect(isActivePath("/dashboard/jobs/approvals", "/dashboard/jobs")).toBe(false);
    expect(isActivePath("/dashboard/jobs/123", "/dashboard/jobs")).toBe(true);
  });
});
