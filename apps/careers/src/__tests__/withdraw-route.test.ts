// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";

// --- Mocks -----------------------------------------------------------------
const { session, db, notify } = vi.hoisted(() => ({
  session: { value: { accountId: "acct-layla" } as null | { accountId: string } },
  db: {
    application: { findUnique: vi.fn(), update: vi.fn() },
    interview: { findMany: vi.fn(), updateMany: vi.fn() },
    activity: { create: vi.fn(), createMany: vi.fn() },
    $transaction: vi.fn(),
  },
  notify: vi.fn(),
}));
vi.mock("@/lib/portal-auth", () => ({ getSession: vi.fn(async () => session.value) }));
vi.mock("@/lib/db", () => ({ default: db }));
vi.mock("@/lib/notifications", () => ({ notifyApplicationWithdrawn: notify }));

import { POST } from "@/app/api/portal/applications/[applicationId]/withdraw/route";

const withdraw = (body: unknown) =>
  POST(
    new Request("http://test/api/portal/applications/app-1/withdraw", { method: "POST", body: JSON.stringify(body) }),
    { params: Promise.resolve({ applicationId: "app-1" }) }
  );

// Layla's application, at interview stage
const laylasApplication = (accountId = "acct-layla", status = "INTERVIEW") => ({
  id: "app-1",
  status,
  candidate: { id: "cand-1", accountId, fullName: "Layla Haddad", email: "layla@example.com" },
  job: { id: "job-1", title: "Data Architect", companyId: "company-a", company: { id: "company-a", name: "SecureMax" } },
});

beforeEach(() => {
  vi.clearAllMocks();
  session.value = { accountId: "acct-layla" };
  db.$transaction.mockImplementation(async (fn: (tx: typeof db) => unknown) => fn(db));
  db.application.update.mockResolvedValue({ id: "app-1", status: "WITHDRAWN", job: { id: "job-1", title: "Data Architect", company: { name: "SecureMax" } } });
  db.interview.findMany.mockResolvedValue([{ id: "int-1" }]);
});

describe("POST /api/portal/applications/[id]/withdraw", () => {
  it("needs a signed-in candidate", async () => {
    session.value = null;
    const res = await withdraw({ reason: "Accepted another offer" });
    expect(res.status).toBe(401);
  });

  it("only accepts one of the listed reasons", async () => {
    const res = await withdraw({ reason: "<script>alert(1)</script>" });
    expect(res.status).toBe(400);
    expect(db.application.findUnique).not.toHaveBeenCalled();
  });

  it("asks for details when the reason is Other", async () => {
    const res = await withdraw({ reason: "Other", reasonDetail: "   " });
    expect(res.status).toBe(400);
  });

  it("treats someone else's application as not found", async () => {
    db.application.findUnique.mockResolvedValue(laylasApplication("acct-someone-else"));
    const res = await withdraw({ reason: "Accepted another offer" });
    expect(res.status).toBe(404);
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("refuses an application that is already closed", async () => {
    db.application.findUnique.mockResolvedValue(laylasApplication("acct-layla", "HIRED"));
    const res = await withdraw({ reason: "Accepted another offer" });
    expect(res.status).toBe(400);
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("withdraws, cancels scheduled interviews and tells the team, all in one transaction", async () => {
    db.application.findUnique.mockResolvedValue(laylasApplication());
    const res = await withdraw({ reason: "Other", reasonDetail: "  Moving abroad  " });

    expect(res.status).toBe(200);
    expect(db.$transaction).toHaveBeenCalledTimes(1);
    expect(db.application.update.mock.calls[0][0].data).toMatchObject({
      status: "WITHDRAWN",
      withdrawnAtStage: "INTERVIEW",
      withdrawnReason: "Moving abroad",
    });
    expect(db.interview.updateMany.mock.calls[0][0]).toEqual({
      where: { applicationId: "app-1", status: "SCHEDULED" },
      data: { status: "CANCELLED" },
    });
    expect(notify).toHaveBeenCalledTimes(1);
  });
});

describe("withdrawal reasons", () => {
  it("accepts every reason the portal offers", async () => {
    const { WITHDRAWAL_REASONS } = await import("@/lib/withdrawal-reasons");
    db.application.findUnique.mockResolvedValue(laylasApplication());
    for (const reason of WITHDRAWAL_REASONS.filter((r) => r !== "Other")) {
      const res = await withdraw({ reason });
      expect(res.status).toBe(200);
    }
  });
});
