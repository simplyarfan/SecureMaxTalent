// @vitest-environment node
import { describe, it, expect, vi } from "vitest";

vi.mock("@/lib/db", () => ({ default: {} }));

import { formatSource } from "../lib/source-label";
import { attachmentError, ATTACHMENT_ACCEPT } from "../lib/attachment-types";
import { readAttachment, storedFileUrl } from "../lib/attachments";
import { canApproveJobs } from "../lib/job-approvals";

function file(name: string, content: string | Uint8Array = "hello"): File {
  return new File([content], name);
}

describe("formatSource", () => {
  it("labels known sources", () => {
    expect(formatSource("DIRECT_APPLY")).toBe("Direct apply");
    expect(formatSource("DIRECT")).toBe("Direct apply");
    expect(formatSource("RECRUITER")).toBe("Added by recruiter");
    expect(formatSource("linkedin")).toBe("LinkedIn");
  });

  it("falls back to sentence case and handles empty values", () => {
    expect(formatSource("CAREER_FAIR")).toBe("Career fair");
    expect(formatSource(null)).toBe("Direct apply");
  });
});

describe("attachment rules", () => {
  it("accepts supported types and rejects others", () => {
    expect(attachmentError(file("cv.pdf"))).toBeNull();
    expect(attachmentError(file("photo.JPG"))).toBeNull();
    expect(attachmentError(file("tool.exe"))).toMatch(/Allowed file types/);
    expect(ATTACHMENT_ACCEPT).toContain(".docx");
  });

  it("rejects files over 10MB", () => {
    const big = new File([new Uint8Array(10 * 1024 * 1024 + 1)], "big.pdf");
    expect(attachmentError(big)).toMatch(/10MB/);
  });

  it("produces a safe, unique storage name and keeps the original name", async () => {
    const result = await readAttachment(file("../My CV (final).pdf"));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.file.originalName).toBe("../My CV (final).pdf");
    expect(result.file.storageName).toMatch(/^\d+-My_CV_final\.pdf$/);
    expect(result.file.mimeType).toBe("application/pdf");
  });

  it("rejects empty uploads", async () => {
    expect(await readAttachment(null)).toEqual({ ok: false, error: "Please choose a file to upload" });
  });

  it("links stored files through the app, never to expiring storage URLs", () => {
    expect(storedFileUrl("local_abc")).toBe("/api/files/local_abc?view=true");
  });
});

describe("canApproveJobs", () => {
  it("allows admins and hiring managers only", () => {
    expect(canApproveJobs("ADMIN")).toBe(true);
    expect(canApproveJobs("HIRING_MANAGER")).toBe(true);
    expect(canApproveJobs("RECRUITER")).toBe(false);
  });
});
