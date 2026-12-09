// @vitest-environment node
import { describe, it, expect, vi } from "vitest";

vi.mock("@/lib/db", () => ({ default: {} }));

import { formatSource } from "../lib/source-label";
import { attachmentError, ATTACHMENT_ACCEPT } from "../lib/attachment-types";
import { readAttachment, storedFileUrl } from "../lib/attachments";
import { canApproveJobs } from "../lib/job-approvals";
import { safeInternalHref, describeDueDate } from "../lib/shared-utils";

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

describe("email template escaping", () => {
  it("escapes markup typed into names and messages", async () => {
    const { generateGeneralEmail } = await import("@/lib/email-templates");
    const html = generateGeneralEmail({
      candidateName: '<a href="https://evil.test">Click</a>',
      candidateEmail: "x@example.com",
      jobTitle: "Engineer",
      subject: "Hello <b>there</b>",
      messageBody: "Line one\n\n<script>alert(1)</script>",
    });
    expect(html).not.toContain('<a href="https://evil.test">');
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
  });

  it("drops non-http links", async () => {
    const { escapeTemplateData } = await import("@/lib/email-templates");
    const data = escapeTemplateData({ meetingUrl: "javascript:alert(1)", companyLogoUrl: "https://a.test/x.png?a=1&b=2" });
    expect(data.meetingUrl).toBeUndefined();
    expect(data.companyLogoUrl).toBe("https://a.test/x.png?a=1&amp;b=2");
  });
});

describe("safeInternalHref", () => {
  it("keeps plain in-app paths", () => {
    expect(safeInternalHref("/dashboard/jobs/1/applicants/2")).toBe("/dashboard/jobs/1/applicants/2");
    expect(safeInternalHref("/dashboard/tasks?tab=assigned_to_me")).toBe("/dashboard/tasks?tab=assigned_to_me");
  });

  it("drops links that could leave the app", () => {
    for (const url of ["https://evil.test", "//evil.test", "/\\evil.test", "javascript:alert(1)", "", null, undefined]) {
      expect(safeInternalHref(url)).toBeNull();
    }
  });
});

describe("describeDueDate", () => {
  // Wednesday 9 December 2026, mid-morning local time
  const now = new Date(2026, 11, 9, 10, 30);

  it("treats the stored date as a calendar day", () => {
    expect(describeDueDate("2026-12-09T00:00:00.000Z", now)).toMatchObject({ label: "Today", isOverdue: false });
    expect(describeDueDate("2026-12-10T00:00:00.000Z", now)).toMatchObject({ label: "Tomorrow", isOverdue: false });
  });

  it("counts whole days overdue", () => {
    expect(describeDueDate("2026-12-07T00:00:00.000Z", now)).toMatchObject({
      label: "2d overdue",
      isOverdue: true,
      daysFromToday: -2,
    });
  });

  it("uses the weekday this week and the date after that", () => {
    expect(describeDueDate("2026-12-12T00:00:00.000Z", now)?.label).toBe("Sat");
    expect(describeDueDate("2026-12-25T00:00:00.000Z", now)?.label).toBe("Dec 25");
  });

  it("returns null when there is no usable date", () => {
    expect(describeDueDate(null, now)).toBeNull();
    expect(describeDueDate("not a date", now)).toBeNull();
  });
});
