// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";

// --- Mocks -----------------------------------------------------------------
const { session, db, cv, docs } = vi.hoisted(() => ({
  session: { value: { accountId: "acct-omar" } as null | { accountId: string } },
  db: {
    candidateAccount: { findUnique: vi.fn(), update: vi.fn() },
    job: { findUnique: vi.fn() },
    candidate: { findFirst: vi.fn(), create: vi.fn(), update: vi.fn() },
    application: { create: vi.fn() },
    document: { updateMany: vi.fn() },
    activity: { create: vi.fn() },
    $transaction: vi.fn(),
  },
  cv: {
    copySavedCvToApplication: vi.fn(),
    copySavedDocumentToApplication: vi.fn(),
    storeApplicationCv: vi.fn(),
    readCvUpload: vi.fn(),
  },
  docs: { readAccountDocuments: vi.fn() },
}));
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: vi.fn(),
}));
vi.mock("@/lib/portal-auth", () => ({ getSession: vi.fn(async () => session.value) }));
vi.mock("@/lib/db", () => ({ default: db }));
vi.mock("@/lib/notifications", () => ({
  createCandidateNotification: vi.fn(),
  notifyNewApplication: vi.fn(),
  getUsersToNotifyForJob: vi.fn(),
}));
vi.mock("@/lib/smtp-email", () => ({ sendApplicationReceivedEmail: vi.fn() }));
vi.mock("@/lib/redis", () => ({ cacheDelete: vi.fn(async () => undefined) }));
vi.mock("@/lib/application-cv", () => ({
  ...cv,
  CV_STORAGE_ERROR: "storage down",
  cvViewPath: (id: string) => `/api/files/${id}?view=true`,
}));
vi.mock("@/lib/account-documents", () => ({ ...docs, MAX_PROFILE_FILES: 5 }));

import { POST } from "@/app/api/careers/apply/route";

const SAVED_DOCS = [
  { id: "doc-cert", name: "AWS certificate.pdf", storagePath: "store/cert", mimeType: "application/pdf", size: 1000, uploadedAt: "2026-12-01" },
  { id: "doc-refs", name: "References.pdf", storagePath: "store/refs", mimeType: "application/pdf", size: 2000, uploadedAt: "2026-12-02" },
];

function applyWith(documentIds: string[]) {
  const form = new FormData();
  form.append("jobId", "job-1");
  form.append("phone", "+966501234567");
  form.append("location", "Riyadh, Saudi Arabia");
  for (const id of documentIds) form.append("documentIds", id);
  return POST(new Request("http://test/api/careers/apply", { method: "POST", body: form }));
}

beforeEach(() => {
  vi.clearAllMocks();
  session.value = { accountId: "acct-omar" };
  db.$transaction.mockImplementation(async (fn: (tx: typeof db) => unknown) => fn(db));
  db.candidateAccount.findUnique.mockResolvedValue({
    id: "acct-omar",
    email: "omar@example.com",
    fullName: "Omar Haddad",
    resumeFileName: "Omar CV.pdf",
    resumeStoragePath: "store/cv",
  });
  db.job.findUnique.mockResolvedValue({ id: "job-1", title: "Data Analyst", companyId: "company-a", status: "ACTIVE", company: { name: "SecureMax" } });
  db.candidate.findFirst.mockResolvedValue(null);
  db.candidate.create.mockResolvedValue({ id: "cand-1", fullName: "Omar Haddad", email: "omar@example.com" });
  db.application.create.mockResolvedValue({ id: "app-1" });
  docs.readAccountDocuments.mockResolvedValue({ info: {}, documents: SAVED_DOCS, hasCv: true });
  cv.copySavedCvToApplication.mockResolvedValue({ documentId: "app-cv", fileName: "Omar CV.pdf" });
  cv.copySavedDocumentToApplication.mockImplementation(async ({ storagePath }: { storagePath: string }) => ({
    documentId: `app-${storagePath.split("/")[1]}`,
  }));
});

describe("POST /api/careers/apply with saved documents", () => {
  it("sends the saved CV and the documents the candidate kept ticked", async () => {
    const res = await applyWith(["doc-cert", "doc-refs"]);
    expect(res.status).toBe(200);
    expect(cv.copySavedDocumentToApplication).toHaveBeenCalledTimes(2);
    const connect = db.application.create.mock.calls[0][0].data.documents.connect;
    expect(connect).toEqual([{ id: "app-cv" }, { id: "app-cert" }, { id: "app-refs" }]);
    expect(db.document.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ["app-cv", "app-cert", "app-refs"] } },
      data: { candidateId: "cand-1" },
    });
  });

  it("sends only the CV when no documents are picked", async () => {
    const res = await applyWith([]);
    expect(res.status).toBe(200);
    expect(docs.readAccountDocuments).not.toHaveBeenCalled();
    expect(cv.copySavedDocumentToApplication).not.toHaveBeenCalled();
  });

  it("refuses a document that isn't on the candidate's own profile", async () => {
    const res = await applyWith(["doc-cert", "someone-elses-doc"]);
    expect(res.status).toBe(400);
    expect(cv.copySavedCvToApplication).not.toHaveBeenCalled();
    expect(db.application.create).not.toHaveBeenCalled();
  });

  it("refuses more documents than a profile can hold", async () => {
    const res = await applyWith(["a", "b", "c", "d", "e", "f"]);
    expect(res.status).toBe(400);
    expect(db.application.create).not.toHaveBeenCalled();
  });
});
