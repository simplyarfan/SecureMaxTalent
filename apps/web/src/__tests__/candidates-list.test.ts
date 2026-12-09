// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";

// --- Mocks -----------------------------------------------------------------
// vi.mock calls are hoisted above imports, so shared mocks must be hoisted too
const { db, currentUser, cache } = vi.hoisted(() => ({
  db: {
    candidate: { findMany: vi.fn(), count: vi.fn() },
    candidateTag: { findMany: vi.fn() },
    communityMember: { findMany: vi.fn() },
    guestApplicant: { findMany: vi.fn() },
    application: { groupBy: vi.fn() },
  },
  currentUser: { id: "user-1", companyId: "company-a", role: "RECRUITER" },
  cache: { keys: [] as string[] },
}));
vi.mock("@/lib/db", () => ({ default: db }));
vi.mock("@/lib/auth", () => ({ getCurrentUser: vi.fn(async () => currentUser) }));
vi.mock("@/lib/onedrive", () => ({ uploadFile: vi.fn() }));
vi.mock("@/lib/redis", () => ({
  // Skip the cache but remember which key each request would use
  cacheAside: vi.fn(async (key: string, fetcher: () => Promise<unknown>) => {
    cache.keys.push(key);
    return fetcher();
  }),
  cacheDelete: vi.fn(async () => undefined),
  invalidateCandidateLists: vi.fn(async () => undefined),
  CACHE_KEYS: { candidates: (id: string) => `candidates:${id}` },
  CACHE_TTL: { SHORT: 60, MEDIUM: 300 },
}));

import { GET } from "@/app/api/candidates/route";

const list = (query = "") => GET(new Request(`http://test/api/candidates?${query}`));
// The where clause of the main candidate query
const candidateWhere = () => db.candidate.findMany.mock.calls[0][0].where;

beforeEach(() => {
  vi.clearAllMocks();
  cache.keys = [];
  db.candidate.findMany.mockResolvedValue([]);
  db.candidate.count.mockResolvedValue(0);
  db.candidateTag.findMany.mockResolvedValue([]);
  db.communityMember.findMany.mockResolvedValue([]);
  db.guestApplicant.findMany.mockResolvedValue([]);
  db.application.groupBy.mockResolvedValue([]);
});

describe("GET /api/candidates filters", () => {
  it("always scopes the list to the signed-in user's company", async () => {
    await list();
    expect(candidateWhere().companyId).toBe("company-a");
  });

  it("filters by pipeline stage on the server", async () => {
    await list("stage=INTERVIEW");
    expect(candidateWhere().applications).toEqual({ some: { status: "INTERVIEW" } });
  });

  it("ignores a stage that is not a real pipeline stage", async () => {
    await list("stage=DROP%20TABLE");
    expect(candidateWhere().applications).toBeUndefined();
  });

  it("maps the source filter to who added the candidate", async () => {
    await list("origin=recruiter");
    expect(candidateWhere().addedById).toEqual({ not: null });
    vi.clearAllMocks();
    db.candidate.findMany.mockResolvedValue([]);
    await list("origin=careers");
    expect(candidateWhere().addedById).toBeNull();
  });

  it("looks up tags only inside the user's company", async () => {
    db.candidateTag.findMany.mockResolvedValue([{ candidateId: "c1" }, { candidateId: "c2" }]);
    await list("tags=t1,t2");
    expect(db.candidateTag.findMany.mock.calls[0][0].where).toEqual({
      tagId: { in: ["t1", "t2"] },
      tag: { companyId: "company-a" },
    });
    expect(candidateWhere().id).toEqual({ in: ["c1", "c2"] });
  });

  it("keeps only candidates that match both the tag and the community filter", async () => {
    db.candidateTag.findMany.mockResolvedValue([{ candidateId: "c1" }, { candidateId: "c2" }]);
    db.communityMember.findMany.mockResolvedValue([{ candidateId: "c2" }, { candidateId: "c3" }]);
    await list("tags=t1&communities=g1");
    expect(db.communityMember.findMany.mock.calls[0][0].where.community).toEqual({ companyId: "company-a" });
    expect(candidateWhere().id).toEqual({ in: ["c2"] });
  });

  it("sorts by name when asked and falls back to newest for unknown sorts", async () => {
    await list("sort=name");
    expect(db.candidate.findMany.mock.calls[0][0].orderBy).toEqual({ fullName: "asc" });
    vi.clearAllMocks();
    db.candidate.findMany.mockResolvedValue([]);
    await list("sort=salary");
    expect(db.candidate.findMany.mock.calls[0][0].orderBy).toEqual({ createdAt: "desc" });
  });

  it("gives every filter combination its own cache entry", async () => {
    await list("stage=OFFER");
    await list("stage=HIRED");
    await list("stage=HIRED&sort=name");
    expect(new Set(cache.keys).size).toBe(3);
    expect(cache.keys.every((key) => key.startsWith("candidates:company-a:"))).toBe(true);
  });

  it("returns company-wide stage counts and the total candidate count", async () => {
    db.application.groupBy.mockResolvedValue([
      { status: "NEW", _count: { _all: 4 } },
      { status: "OFFER", _count: { _all: 1 } },
    ]);
    db.candidate.count.mockResolvedValue(7);
    const body = await (await list("stage=OFFER")).json();
    expect(body.stageCounts).toEqual({ NEW: 4, OFFER: 1 });
    expect(body.allCount).toBe(7);
    expect(db.application.groupBy.mock.calls[0][0].where).toEqual({ job: { companyId: "company-a" } });
  });
});
