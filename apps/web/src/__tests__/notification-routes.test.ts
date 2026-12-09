// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";

const { db, cache } = vi.hoisted(() => ({
  db: { notification: { updateMany: vi.fn(), deleteMany: vi.fn() } },
  cache: { cacheDelete: vi.fn(async () => undefined) },
}));
vi.mock("@/lib/db", () => ({ default: db }));
vi.mock("@/lib/auth", () => ({ getCurrentUser: vi.fn(async () => ({ id: "omar", companyId: "company-a" })) }));
vi.mock("@/lib/redis", () => cache);

import { PATCH, DELETE } from "@/app/api/notifications/[id]/route";

const params = { params: Promise.resolve({ id: "n-1" }) };
const patch = (body?: unknown) =>
  PATCH(
    new Request("http://test/api/notifications/n-1", {
      method: "PATCH",
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
    params
  );

beforeEach(() => {
  vi.clearAllMocks();
  db.notification.updateMany.mockResolvedValue({ count: 1 });
  db.notification.deleteMany.mockResolvedValue({ count: 1 });
});

describe("PATCH /api/notifications/[id]", () => {
  it("only updates the signed-in user's own notification", async () => {
    await patch({ read: true });
    expect(db.notification.updateMany).toHaveBeenCalledWith({
      where: { id: "n-1", userId: "omar" },
      data: { read: true },
    });
  });

  it("answers 404 for someone else's notification", async () => {
    db.notification.updateMany.mockResolvedValue({ count: 0 });
    const res = await patch({ read: true });
    expect(res.status).toBe(404);
    expect(cache.cacheDelete).not.toHaveBeenCalled();
  });

  it("marks as read when there is no body", async () => {
    const res = await patch();
    expect(res.status).toBe(200);
    expect(db.notification.updateMany.mock.calls[0][0].data).toEqual({ read: true });
  });

  it("rejects a read value that is not true or false", async () => {
    const res = await patch({ read: "yes" });
    expect(res.status).toBe(400);
    expect(db.notification.updateMany).not.toHaveBeenCalled();
  });

  it("clears every cached list for the user so the badge updates", async () => {
    await patch({ read: true });
    expect(cache.cacheDelete).toHaveBeenCalledWith("notifications:omar:*");
  });
});

describe("DELETE /api/notifications/[id]", () => {
  it("only deletes the user's own notification", async () => {
    db.notification.deleteMany.mockResolvedValue({ count: 0 });
    const res = await DELETE(new Request("http://test/api/notifications/n-1", { method: "DELETE" }), params);
    expect(res.status).toBe(404);
    expect(db.notification.deleteMany).toHaveBeenCalledWith({ where: { id: "n-1", userId: "omar" } });
  });
});
