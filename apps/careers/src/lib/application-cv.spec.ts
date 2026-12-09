// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";

const uploadApplicationFile = vi.fn();
const documentCreate = vi.fn();

vi.mock("@/lib/onedrive", () => ({
  uploadApplicationFile: (...args: unknown[]) => uploadApplicationFile(...args),
  downloadFile: vi.fn(),
  generateVisitorId: () => "visitor-1",
}));
vi.mock("@/lib/db", () => ({
  default: { document: { create: (...args: unknown[]) => documentCreate(...args) } },
}));

import { readCvUpload, storeApplicationCv } from "./application-cv";

const pdfBytes = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\n%%EOF\n");
const docxBytes = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]);

describe("readCvUpload", () => {
  it("accepts a real PDF and keeps the candidate's file name", async () => {
    const result = await readCvUpload(new File([pdfBytes], "Majed CV.pdf"));
    expect(result).toMatchObject({ mimeType: "application/pdf", fileName: "Majed CV.pdf" });
  });

  it("accepts a DOCX even when the browser sends no MIME type", async () => {
    const result = await readCvUpload(new File([docxBytes], "cv.docx", { type: "" }));
    expect(result).toMatchObject({
      mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });
  });

  it("rejects a text file renamed to .pdf", async () => {
    const result = await readCvUpload(new File(["hello"], "cv.pdf", { type: "application/pdf" }));
    expect(result).toHaveProperty("error");
  });

  it("rejects other file types and empty files", async () => {
    expect(await readCvUpload(new File([pdfBytes], "cv.png"))).toHaveProperty("error");
    expect(await readCvUpload(new File([], "cv.pdf"))).toHaveProperty("error");
  });

  it("strips path characters from the file name", async () => {
    const result = await readCvUpload(new File([pdfBytes], "..\\evil/cv.pdf"));
    expect(result).toMatchObject({ fileName: ".._evil_cv.pdf" });
  });
});

describe("storeApplicationCv", () => {
  beforeEach(() => vi.clearAllMocks());

  it("creates a document with the original file name after uploading", async () => {
    uploadApplicationFile.mockResolvedValue({
      fileId: "od-1",
      fileName: "cv.pdf",
      fileSize: 42,
      webUrl: "https://example.test/cv",
      downloadUrl: "https://example.test/dl",
      folderPath: "/Applications/job/visitor",
    });
    documentCreate.mockResolvedValue({ id: "doc-1" });

    const stored = await storeApplicationCv({
      buffer: pdfBytes,
      fileName: "Majed CV.pdf",
      mimeType: "application/pdf",
      jobId: "job-1",
    });

    expect(stored).toEqual({ documentId: "doc-1", fileName: "Majed CV.pdf" });
    expect(documentCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ oneDriveId: "od-1", fileName: "Majed CV.pdf", documentType: "CV" }),
      })
    );
  });

  it("throws and records nothing when storage fails", async () => {
    uploadApplicationFile.mockRejectedValue(new Error("Graph unavailable"));
    await expect(
      storeApplicationCv({ buffer: pdfBytes, fileName: "cv.pdf", mimeType: "application/pdf", jobId: "job-1" })
    ).rejects.toThrow("Graph unavailable");
    expect(documentCreate).not.toHaveBeenCalled();
  });
});
