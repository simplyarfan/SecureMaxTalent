// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";

const { db } = vi.hoisted(() => ({
  db: {
    community: { findFirst: vi.fn(), updateMany: vi.fn(), deleteMany: vi.fn() },
  },
}));
vi.mock("@/lib/db", () => ({ default: db }));
vi.mock("@/lib/auth", () => ({
  getCurrentUser: vi.fn(async () => ({ id: "user-1", companyId: "company-a", role: "RECRUITER" })),
}));

import { GET, DELETE } from "@/app/api/communities/[id]/route";

const params = { params: Promise.resolve({ id: "community-1" }) };

beforeEach(() => vi.clearAllMocks());

describe("/api/communities/[id]", () => {
  it("looks communities up inside the user's company only", async () => {
    db.community.findFirst.mockResolvedValue(null);
    const res = await GET(new Request("http://test"), params);
    expect(res.status).toBe(404);
    expect(db.community.findFirst.mock.calls[0][0].where).toMatchObject({ id: "community-1", companyId: "company-a" });
  });

  it("returns 404 when deleting another company's community", async () => {
    db.community.deleteMany.mockResolvedValue({ count: 0 });
    const res = await DELETE(new Request("http://test", { method: "DELETE" }), params);
    expect(res.status).toBe(404);
    expect(db.community.deleteMany.mock.calls[0][0].where).toMatchObject({ id: "community-1", companyId: "company-a" });
  });
});
