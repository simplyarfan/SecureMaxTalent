// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";

// --- Mocks -----------------------------------------------------------------
// vi.mock calls are hoisted above imports, so shared mocks must be hoisted too
const { db, auth } = vi.hoisted(() => ({
  db: {
    candidate: { findFirst: vi.fn(), update: vi.fn(), delete: vi.fn() },
    job: { findUnique: vi.fn(), update: vi.fn(), delete: vi.fn() },
    jobPublishRequest: { findFirst: vi.fn(), deleteMany: vi.fn() },
    jobApprovalComment: { deleteMany: vi.fn() },
    application: { deleteMany: vi.fn() },
    $transaction: vi.fn(),
  },
  auth: {
    user: { id: "omar", companyId: "company-a", role: "RECRUITER", fullName: "Omar Siddiqui" } as {
      id: string;
      companyId: string;
      role: string;
      fullName: string;
    } | null,
  },
}));
vi.mock("@/lib/db", () => ({ default: db }));
vi.mock("@/lib/auth", () => ({ getCurrentUser: vi.fn(async () => auth.user) }));
vi.mock("@/lib/redis", () => ({
  // No cache in tests: always run the loader
  cacheAside: vi.fn(async (_key: string, load: () => Promise<unknown>) => load()),
  cacheDelete: vi.fn(async () => undefined),
  invalidateCandidateLists: vi.fn(async () => undefined),
  invalidateJobCaches: vi.fn(async () => undefined),
  CACHE_KEYS: { candidate: (id: string) => `candidate:${id}`, job: (id: string) => `job:${id}`, careerJobs: (c: string) => `career:${c}` },
  CACHE_TTL: { SHORT: 30, MEDIUM: 300, LONG: 3600 },
}));
vi.mock("@/lib/notifications", () => ({
  getCompanyRecruitersAndManagers: vi.fn(async () => []),
  notifyJobPublished: vi.fn(),
  notifyJobClosed: vi.fn(),
}));
vi.mock("@/lib/job-alerts", () => ({ notifyJobAlerts: vi.fn(async () => undefined) }));

import * as candidateRoute from "@/app/api/candidates/[id]/route";
import * as jobRoute from "@/app/api/jobs/[id]/route";

const params = (id: string) => ({ params: Promise.resolve({ id }) });
const req = (method: string, body?: unknown) =>
  new Request("http://test/api/x", { method, ...(body !== undefined && { body: JSON.stringify(body) }) });

// A job that belongs to another company
const otherCompanyJob = { id: "job-b", status: "DRAFT", title: "Their job", companyId: "company-b" };

beforeEach(() => {
  vi.clearAllMocks();
  auth.user = { id: "omar", companyId: "company-a", role: "RECRUITER", fullName: "Omar Siddiqui" };
  db.$transaction.mockImplementation(async (ops: unknown) => ops);
});

describe("signed-out requests", () => {
  it("are refused before touching the database", async () => {
    auth.user = null;
    const responses = await Promise.all([
      candidateRoute.GET(req("GET"), params("cand-1")),
      candidateRoute.PATCH(req("PATCH", { fullName: "X" }), params("cand-1")),
      candidateRoute.DELETE(req("DELETE"), params("cand-1")),
      jobRoute.GET(req("GET"), params("job-1")),
      jobRoute.PATCH(req("PATCH", { title: "X" }), params("job-1")),
      jobRoute.DELETE(req("DELETE"), params("job-1")),
    ]);
    expect(responses.map((r) => r.status)).toEqual([401, 401, 401, 401, 401, 401]);
    expect(db.candidate.findFirst).not.toHaveBeenCalled();
    expect(db.job.findUnique).not.toHaveBeenCalled();
  });
});

describe("candidates from another company", () => {
  beforeEach(() => {
    // The lookup is scoped to the user's company, so another company's candidate is not found
    db.candidate.findFirst.mockResolvedValue(null);
  });

  it("cannot be read", async () => {
    const res = await candidateRoute.GET(req("GET"), params("cand-b"));
    expect(res.status).toBe(404);
    expect(db.candidate.findFirst.mock.calls[0][0].where).toEqual({ id: "cand-b", companyId: "company-a" });
  });

  it("cannot be edited", async () => {
    const res = await candidateRoute.PATCH(req("PATCH", { fullName: "Renamed" }), params("cand-b"));
    expect(res.status).toBe(404);
    expect(db.candidate.findFirst.mock.calls[0][0].where).toEqual({ id: "cand-b", companyId: "company-a" });
    expect(db.candidate.update).not.toHaveBeenCalled();
  });

  it("cannot be deleted", async () => {
    const res = await candidateRoute.DELETE(req("DELETE"), params("cand-b"));
    expect(res.status).toBe(404);
    expect(db.candidate.findFirst.mock.calls[0][0].where).toEqual({ id: "cand-b", companyId: "company-a" });
    expect(db.candidate.delete).not.toHaveBeenCalled();
  });
});

describe("candidate edits", () => {
  beforeEach(() => {
    db.candidate.findFirst.mockResolvedValue({ id: "cand-a", companyId: "company-a" });
  });

  it("refuse a resume link that is not a web address", async () => {
    const res = await candidateRoute.PATCH(req("PATCH", { resumeUrl: "javascript:alert(1)" }), params("cand-a"));
    expect(res.status).toBe(400);
    expect(db.candidate.update).not.toHaveBeenCalled();
  });

  it("refuse an email that is not an email", async () => {
    const res = await candidateRoute.PATCH(req("PATCH", { email: "not-an-email" }), params("cand-a"));
    expect(res.status).toBe(400);
    expect(db.candidate.update).not.toHaveBeenCalled();
  });
});

describe("jobs from another company", () => {
  beforeEach(() => {
    db.job.findUnique.mockResolvedValue(otherCompanyJob);
  });

  it("look the same as a job that does not exist", async () => {
    db.job.findUnique.mockResolvedValue({ ...otherCompanyJob, applications: [], createdBy: null });
    const res = await jobRoute.GET(req("GET"), params("job-b"));
    expect(res.status).toBe(404);
  });

  it("cannot be edited", async () => {
    const res = await jobRoute.PATCH(req("PATCH", { title: "Hijacked" }), params("job-b"));
    expect(res.status).toBe(404);
    expect(db.job.update).not.toHaveBeenCalled();
  });

  it("cannot be deleted", async () => {
    const res = await jobRoute.DELETE(req("DELETE"), params("job-b"));
    expect(res.status).toBe(404);
    expect(db.$transaction).not.toHaveBeenCalled();
    expect(db.job.delete).not.toHaveBeenCalled();
  });
});

describe("deleting a job", () => {
  it("is refused for a live job", async () => {
    db.job.findUnique.mockResolvedValue({ ...otherCompanyJob, companyId: "company-a", status: "ACTIVE" });
    db.jobPublishRequest.findFirst.mockResolvedValue(null);
    const res = await jobRoute.DELETE(req("DELETE"), params("job-a"));
    expect(res.status).toBe(400);
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("removes a draft and everything under it in one transaction", async () => {
    db.job.findUnique.mockResolvedValue({ ...otherCompanyJob, id: "job-a", companyId: "company-a" });
    db.jobPublishRequest.findFirst.mockResolvedValue(null);
    const res = await jobRoute.DELETE(req("DELETE"), params("job-a"));
    expect(res.status).toBe(200);
    expect(db.$transaction).toHaveBeenCalledTimes(1);
    expect(db.job.delete).toHaveBeenCalledWith({ where: { id: "job-a" } });
    expect(db.application.deleteMany).toHaveBeenCalledWith({ where: { jobId: "job-a" } });
  });
});
