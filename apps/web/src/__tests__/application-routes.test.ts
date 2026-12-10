// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";

// --- Mocks -----------------------------------------------------------------
// vi.mock calls are hoisted above imports, so shared mocks must be hoisted too
const { db, currentUser } = vi.hoisted(() => ({
  db: {
    application: { findUnique: vi.fn(), findFirst: vi.fn(), update: vi.fn() },
    activity: { create: vi.fn() },
    emailLog: { findMany: vi.fn() },
    $transaction: vi.fn(),
  },
  currentUser: { id: "user-1", companyId: "company-a", role: "RECRUITER", microsoftConnected: false },
}));
vi.mock("@/lib/db", () => ({ default: db }));
vi.mock("@/lib/auth", () => ({ getCurrentUser: vi.fn(async () => currentUser) }));
vi.mock("@/lib/notifications", () => ({ notifyApplicationStatusChange: vi.fn(async () => null) }));
const graph = vi.hoisted(() => ({
  sendEmail: vi.fn(),
  replyToMessage: vi.fn(),
  getThreadMessages: vi.fn(async () => ({ ok: false, reason: "not-found" })),
}));
vi.mock("@/lib/microsoft-graph", () => graph);
vi.mock("@/lib/redis", () => ({
  invalidateCandidateLists: vi.fn(async () => undefined),
  invalidateJobCaches: vi.fn(async () => undefined),
}));
vi.mock("next/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/server")>();
  // after() needs a request scope; run the callback immediately in tests
  return { ...actual, after: (fn: () => unknown) => void fn() };
});

import { PATCH } from "@/app/api/applications/[id]/route";
import { GET as getCommunications } from "@/app/api/applications/[id]/communication/route";

const params = (id: string) => ({ params: Promise.resolve({ id }) });
const patch = (body: unknown) =>
  PATCH(new Request("http://test/api/applications/app-1", { method: "PATCH", body: JSON.stringify(body) }), params("app-1"));

beforeEach(() => {
  vi.clearAllMocks();
  // Run transactions against the same mock client
  db.$transaction.mockImplementation(async (fn: (tx: typeof db) => unknown) => fn(db));
  db.application.update.mockImplementation(async ({ data }: { data: object }) => ({ id: "app-1", ...data }));
});

describe("PATCH /api/applications/[id]", () => {
  it("hides applications from another company", async () => {
    db.application.findUnique.mockResolvedValue({ status: "NEW", job: { companyId: "company-b" } });
    const res = await patch({ status: "SCREENING" });
    expect(res.status).toBe(404);
    expect(db.application.update).not.toHaveBeenCalled();
  });

  it("rejects unknown statuses", async () => {
    const res = await patch({ status: "PROMOTED" });
    expect(res.status).toBe(400);
  });

  it("records the current stage when the rejection stage is not a real stage", async () => {
    db.application.findUnique.mockResolvedValue({ status: "INTERVIEW", job: { companyId: "company-a" } });
    await patch({ status: "REJECTED", rejectedAtStage: "<script>" });
    const { data } = db.application.update.mock.calls[0][0];
    expect(data.status).toBe("REJECTED");
    expect(data.rejectedAtStage).toBe("INTERVIEW");
    expect(data.rejectedAt).toBeInstanceOf(Date);
  });

  it("clears the old rejection when an application is reopened", async () => {
    db.application.findUnique.mockResolvedValue({ status: "REJECTED", job: { companyId: "company-a" } });
    await patch({ status: "OFFER" });
    const { data } = db.application.update.mock.calls[0][0];
    expect(data).toEqual({ status: "OFFER", rejectedAt: null, rejectedAtStage: null });
  });

  it("saves the status and the activity record in one transaction, as the signed-in user", async () => {
    db.application.findUnique.mockResolvedValue({ status: "NEW", job: { companyId: "company-a" } });
    const res = await patch({ status: "SCREENING" });
    expect(res.status).toBe(200);
    expect(db.$transaction).toHaveBeenCalledTimes(1);
    expect(db.activity.create.mock.calls[0][0].data).toMatchObject({
      userId: "user-1",
      action: "STATUS_CHANGED_TO_SCREENING",
      metadata: { oldStatus: "NEW", newStatus: "SCREENING" },
    });
  });
});

describe("GET /api/applications/[id]/communication", () => {
  it("only reads applications in the user's company", async () => {
    db.application.findFirst.mockResolvedValue(null);
    const res = await getCommunications(new Request("http://test"), params("app-1"));
    expect(res.status).toBe(404);
    expect(db.application.findFirst.mock.calls[0][0].where).toEqual({ id: "app-1", job: { companyId: "company-a" } });
  });

  it("returns who sent each email", async () => {
    db.application.findFirst.mockResolvedValue({ id: "app-1" });
    db.emailLog.findMany.mockResolvedValue([
      { id: "e1", sentById: "user-1", subject: "Hi", sentAt: new Date("2026-12-02T10:00:00Z"), senderEmail: "omar@securemax.test", recipientEmail: "c@example.com", sentBy: { id: "user-1", fullName: "Omar Siddiqui", avatarUrl: null } },
      { id: "e2", sentById: "user-9", subject: "Old", sentAt: new Date("2026-12-01T10:00:00Z"), senderEmail: "old@securemax.test", recipientEmail: "c@example.com", sentBy: null },
    ]);
    const res = await getCommunications(new Request("http://test"), params("app-1"));
    const body = await res.json();
    const [first, second] = body.data.communications;
    expect(first).toMatchObject({ fromName: "Omar Siddiqui", from: "omar@securemax.test", isFromCandidate: false, type: "sent" });
    expect(second.fromName).toBe("old@securemax.test");
  });

  it("puts the candidate's replies under the email they answer", async () => {
    db.application.findFirst.mockResolvedValue({ id: "app-1" });
    db.emailLog.findMany.mockResolvedValue([
      { id: "e3", sentById: "user-1", subject: "About your application", sentAt: new Date("2026-12-03T10:00:00Z"), senderEmail: "omar@securemax.test", recipientEmail: "C@Example.com", sentBy: { id: "user-1", fullName: "Omar Siddiqui", avatarUrl: null } },
    ]);
    graph.getThreadMessages.mockResolvedValueOnce({
      ok: true,
      messages: [
        { id: "m1", subject: "RE: About your application", fromAddress: "c@example.com", fromName: "Cand", sentAt: "2026-12-03T11:00:00Z", bodyHtml: "<p>Thanks</p>", bodyPreview: "Thanks", isRead: false, hasAttachments: false },
      ],
    } as never);
    const res = await getCommunications(new Request("http://test"), params("app-1"));
    const body = await res.json();
    const [thread] = body.data.communications;
    expect(thread.replies).toHaveLength(1);
    expect(thread.replies[0]).toMatchObject({ id: "m1", isFromCandidate: true });
    expect(thread.awaitingReply).toBe(true);
  });
});
