// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";

// --- Mocks -----------------------------------------------------------------
// vi.mock calls are hoisted above imports, so shared mocks must be hoisted too
const { db, auth } = vi.hoisted(() => ({
  db: {
    task: { create: vi.fn(), update: vi.fn(), delete: vi.fn(), findFirst: vi.fn() },
    user: { findFirst: vi.fn() },
    notification: { create: vi.fn() },
    $transaction: vi.fn(),
  },
  auth: {
    user: { id: "omar", companyId: "company-a", role: "RECRUITER", fullName: "Omar Siddiqui" },
  },
}));
vi.mock("@/lib/db", () => ({ default: db }));
vi.mock("@/lib/auth", () => ({ getCurrentUser: vi.fn(async () => auth.user) }));

import { POST } from "@/app/api/tasks/route";
import { PATCH, DELETE } from "@/app/api/tasks/[id]/route";

const json = (body: unknown) => ({ method: "POST", body: JSON.stringify(body) });
const create = (body: unknown) => POST(new Request("http://test/api/tasks", json(body)));
const params = { params: Promise.resolve({ id: "task-1" }) };
const update = (body: unknown) =>
  PATCH(new Request("http://test/api/tasks/task-1", { method: "PATCH", body: JSON.stringify(body) }), params);
const remove = () => DELETE(new Request("http://test/api/tasks/task-1", { method: "DELETE" }), params);

// A task Noura created and handed to Omar
const assignedToOmar = {
  id: "task-1",
  title: "Call back Majed",
  status: "PENDING",
  companyId: "company-a",
  createdById: "noura",
  assigneeId: "omar",
};

beforeEach(() => {
  vi.clearAllMocks();
  auth.user = { id: "omar", companyId: "company-a", role: "RECRUITER", fullName: "Omar Siddiqui" };
  db.$transaction.mockImplementation(async (fn: (tx: typeof db) => unknown) => fn(db));
  db.task.create.mockImplementation(async ({ data }: { data: object }) => ({ id: "task-new", ...data }));
  db.task.update.mockImplementation(async ({ data }: { data: object }) => ({ ...assignedToOmar, ...data }));
});

describe("POST /api/tasks", () => {
  it("requires a title", async () => {
    const res = await create({ title: "   " });
    expect(res.status).toBe(400);
    expect(db.task.create).not.toHaveBeenCalled();
  });

  it("rejects a due date that is not a date", async () => {
    const res = await create({ title: "Prep panel", dueDate: "next week-ish" });
    expect(res.status).toBe(400);
  });

  it("refuses to assign a task to someone outside the company", async () => {
    db.user.findFirst.mockResolvedValue(null);
    const res = await create({ title: "Prep panel", assigneeId: "someone-else" });
    expect(res.status).toBe(400);
    expect(db.user.findFirst.mock.calls[0][0].where).toMatchObject({ id: "someone-else", companyId: "company-a" });
    expect(db.task.create).not.toHaveBeenCalled();
  });

  it("saves the task in the user's company and tells the assignee", async () => {
    db.user.findFirst.mockResolvedValue({ id: "noura" });
    const res = await create({ title: "Prep panel", assigneeId: "noura", dueDate: "2026-12-10" });
    expect(res.status).toBe(200);
    const { data } = db.task.create.mock.calls[0][0];
    expect(data).toMatchObject({ companyId: "company-a", createdById: "omar", assigneeId: "noura", status: "PENDING" });
    expect(db.notification.create.mock.calls[0][0].data).toMatchObject({
      userId: "noura",
      type: "TASK_ASSIGNED",
      actionUrl: "/dashboard/tasks?tab=assigned_to_me",
    });
  });

  it("does not notify you about a task you gave yourself", async () => {
    db.user.findFirst.mockResolvedValue({ id: "omar" });
    await create({ title: "Note to self", assigneeId: "omar" });
    expect(db.notification.create).not.toHaveBeenCalled();
  });
});

describe("PATCH /api/tasks/[id]", () => {
  it("hides tasks from other companies", async () => {
    db.task.findFirst.mockResolvedValue(null);
    const res = await update({ status: "COMPLETED" });
    expect(res.status).toBe(404);
    expect(db.task.findFirst.mock.calls[0][0].where).toEqual({ id: "task-1", companyId: "company-a" });
  });

  it("hides a teammate's private task from someone not involved in it", async () => {
    db.task.findFirst.mockResolvedValue({ ...assignedToOmar, assigneeId: "noura" });
    const res = await update({ status: "COMPLETED" });
    expect(res.status).toBe(404);
  });

  it("lets the assignee tick a task off and tells the person who set it", async () => {
    db.task.findFirst.mockResolvedValue(assignedToOmar);
    const res = await update({ status: "COMPLETED" });
    expect(res.status).toBe(200);
    const { data } = db.task.update.mock.calls[0][0];
    expect(data.status).toBe("COMPLETED");
    expect(data.completedAt).toBeInstanceOf(Date);
    expect(db.notification.create.mock.calls[0][0].data).toMatchObject({ userId: "noura" });
  });

  it("does not let the assignee rewrite a task someone else created", async () => {
    db.task.findFirst.mockResolvedValue(assignedToOmar);
    const res = await update({ title: "Something easier" });
    expect(res.status).toBe(403);
    expect(db.task.update).not.toHaveBeenCalled();
  });

  it("clears the completion time when a task is reopened", async () => {
    db.task.findFirst.mockResolvedValue({ ...assignedToOmar, status: "COMPLETED" });
    await update({ status: "PENDING" });
    expect(db.task.update.mock.calls[0][0].data.completedAt).toBeNull();
  });

  it("rejects unknown statuses", async () => {
    db.task.findFirst.mockResolvedValue(assignedToOmar);
    const res = await update({ status: "DONE-ISH" });
    expect(res.status).toBe(400);
  });
});

describe("DELETE /api/tasks/[id]", () => {
  it("only lets the creator delete a task", async () => {
    db.task.findFirst.mockResolvedValue(assignedToOmar);
    const res = await remove();
    expect(res.status).toBe(403);
    expect(db.task.delete).not.toHaveBeenCalled();
  });

  it("lets an admin delete any task in their company", async () => {
    auth.user = { ...auth.user, id: "admin-1", role: "ADMIN" };
    db.task.findFirst.mockResolvedValue(assignedToOmar);
    const res = await remove();
    expect(res.status).toBe(200);
    expect(db.task.delete).toHaveBeenCalledWith({ where: { id: "task-1" } });
  });
});
