/**
 * Document Parsers
 *
 * Utilities for extracting text from various document formats.
 * Currently supports PDF and DOCX files.
 * Also includes a structured CV parser for extracting candidate data.
 *
 * @module @apex-talent/utils/parsers
 */

// CV Parser - Structured data extraction from CV text
export {
  parseCV,
  parseCVAsync,
  validateCVContent,
  type ParsedCVData,
  type ExperienceEntry,
  type EducationEntry,
  type CertificationEntry,
  type ProjectEntry,
  type CVValidationResult,
} from "./cv-parser";

// OpenResume Parser - Layout-aware PDF parsing (coordinate-based)
export { parseCVFromPDF } from "./open-resume-parser";

import { parseCV } from "./cv-parser";
import type { ParsedCVData } from "./cv-parser";
import { parseCVFromPDF } from "./open-resume-parser";
import { extractText } from "unpdf";
import mammoth from "mammoth";

// ============================================
// Types
// ============================================

export interface ParseResult {
  text: string;
  /** Number of pages (PDF only) */
  pageCount?: number;
  /** File format detected */
  format: "pdf" | "docx" | "doc" | "txt" | "unknown";
}

export interface ParseOptions {
  /** Merge all pages into single string (PDF only) */
  mergePages?: boolean;
  /** Maximum text length to return (0 = unlimited) */
  maxLength?: number;
}

// ============================================
// PDF Parser
// ============================================

/**
 * Extract text from a PDF file buffer
 *
 * @param buffer - The PDF file as a Buffer
 * @param options - Parse options
 * @returns Extracted text content
 *
 * @example
 * const pdfBuffer = await fs.readFile('resume.pdf');
 * const text = await extractTextFromPDF(pdfBuffer);
 */
export async function extractTextFromPDF(
  buffer: Buffer,
  options: ParseOptions = {}
): Promise<string> {
  const { mergePages = true, maxLength = 0 } = options;

  try {
    const uint8Array = new Uint8Array(buffer);
    const { text } = await extractText(uint8Array, { mergePages: mergePages as true });

    if (!text || text.trim().length === 0) {
      throw new Error("No text content found in PDF");
    }

    const result = text.trim();
    return maxLength > 0 ? result.slice(0, maxLength) : result;
  } catch (error) {
    console.error("[PDF Parser] Extraction error:", error);
    throw new Error(
      error instanceof Error
        ? `Failed to parse PDF: ${error.message}`
        : "Failed to parse PDF file"
    );
  }
}

// ============================================
// DOCX Parser
// ============================================

/**
 * Extract text from a DOCX file buffer
 *
 * @param buffer - Buffer containing the DOCX file data
 * @param options - Parse options
 * @returns Extracted text content
 *
 * @example
 * const docxBuffer = await fs.readFile('resume.docx');
 * const text = await extractTextFromDOCX(docxBuffer);
 */
export async function extractTextFromDOCX(
  buffer: Buffer,
  options: ParseOptions = {}
): Promise<string> {
  const { maxLength = 0 } = options;

  try {
    const result = await mammoth.extractRawText({ buffer });

    if (!result.value || result.value.trim().length === 0) {
      throw new Error("No text content found in DOCX");
    }

    const text = result.value.trim();
    return maxLength > 0 ? text.slice(0, maxLength) : text;
  } catch (error) {
    console.error("[DOCX Parser] Extraction error:", error);
    throw new Error(
      error instanceof Error
        ? `Failed to parse DOCX: ${error.message}`
        : "Failed to parse DOCX file"
    );
  }
}

// ============================================
// Universal Parser
// ============================================

/**
 * Detect file type from buffer magic bytes
 */
function detectFileType(buffer: Buffer): "pdf" | "docx" | "unknown" {
  // PDF magic bytes: %PDF
  if (buffer.length >= 4 && buffer.toString("ascii", 0, 4) === "%PDF") {
    return "pdf";
  }

  // DOCX/ZIP magic bytes: PK (0x50 0x4B)
  if (buffer.length >= 2 && buffer[0] === 0x50 && buffer[1] === 0x4b) {
    return "docx";
  }

  return "unknown";
}

/**
 * Extract text from a document, auto-detecting format
 *
 * Supports:
 * - PDF files
 * - DOCX files (Microsoft Word 2007+)
 *
 * @param buffer - File buffer
 * @param fileName - Optional filename to help with format detection
 * @param options - Parse options
 * @returns Parse result with text and metadata
 *
 * @example
 * const result = await parseDocument(buffer, 'resume.pdf');
 * console.log(result.text);
 * console.log(result.format); // 'pdf'
 */
export async function parseDocument(
  buffer: Buffer,
  fileName?: string,
  options: ParseOptions = {}
): Promise<ParseResult> {
  // Try to detect from magic bytes first
  let format = detectFileType(buffer);

  // Fallback to filename extension if detection failed
  if (format === "unknown" && fileName) {
    const ext = fileName.toLowerCase().split(".").pop();
    if (ext === "pdf") format = "pdf";
    else if (ext === "docx" || ext === "doc") format = "docx";
  }

  switch (format) {
    case "pdf":
      return {
        text: await extractTextFromPDF(buffer, options),
        format: "pdf",
      };

    case "docx":
      return {
        text: await extractTextFromDOCX(buffer, options),
        format: "docx",
      };

    default:
      throw new Error(
        "Unsupported file format. Please upload a PDF or DOCX file."
      );
  }
}

// ============================================
// Validation
// ============================================

/**
 * Allowed MIME types for CV uploads
 */
export const ALLOWED_CV_MIME_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
] as const;

/**
 * Maximum file size for CV uploads (10MB)
 */
export const MAX_CV_FILE_SIZE = 10 * 1024 * 1024;

/**
 * Validate a CV file before parsing
 *
 * @param file - File object with type and size
 * @returns Validation result
 */
export function validateCVFile(file: {
  type: string;
  size: number;
  name?: string;
}): { valid: boolean; error?: string } {
  // Check file size
  if (file.size > MAX_CV_FILE_SIZE) {
    return {
      valid: false,
      error: `File too large. Maximum size is ${MAX_CV_FILE_SIZE / (1024 * 1024)}MB.`,
    };
  }

  // Check file size minimum (likely empty or corrupt)
  if (file.size < 100) {
    return {
      valid: false,
      error: "File appears to be empty or corrupt.",
    };
  }

  // Check MIME type
  if (!ALLOWED_CV_MIME_TYPES.includes(file.type as typeof ALLOWED_CV_MIME_TYPES[number])) {
    return {
      valid: false,
      error: "Invalid file type. Please upload a PDF or Word document.",
    };
  }

  return { valid: true };
}

/**
 * Get file extension from MIME type
 */
export function getExtensionFromMimeType(mimeType: string): string {
  const mimeMap: Record<string, string> = {
    "application/pdf": "pdf",
    "application/msword": "doc",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  };

  return mimeMap[mimeType] || "bin";
}

/**
 * Get MIME type from file extension
 */
export function getMimeTypeFromExtension(extension: string): string {
  const extMap: Record<string, string> = {
    pdf: "application/pdf",
    doc: "application/msword",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  };

  return extMap[extension.toLowerCase()] || "application/octet-stream";
}

// ============================================
// Unified CV Parser (buffer → ParsedCVData)
// ============================================

/**
 * Parse a CV file buffer into structured data, auto-detecting the format.
 *
 * For **PDFs**, uses the OpenResume layout-aware parser (pdfjs-dist with coordinates)
 * which accurately preserves document structure, bold text, and spatial relationships.
 *
 * For **DOCX/DOC**, extracts text via mammoth then uses the regex-based parser.
 *
 * For **plain text**, uses the regex-based parser directly.
 *
 * @param buffer - File buffer
 * @param fileName - Optional filename for format detection fallback
 * @returns Parsed CV data
 *
 * @example
 * const buffer = Buffer.from(await file.arrayBuffer());
 * const parsed = await parseCVFromBuffer(buffer, file.name);
 * console.log(parsed.fullName, parsed.email, parsed.experience);
 */
export async function parseCVFromBuffer(
  buffer: Buffer,
  fileName?: string
): Promise<ParsedCVData> {
  // Detect format from magic bytes
  let format = detectFileType(buffer);

  // Fallback to filename extension
  if (format === "unknown" && fileName) {
    const ext = fileName.toLowerCase().split(".").pop();
    if (ext === "pdf") format = "pdf";
    else if (ext === "docx" || ext === "doc") format = "docx";
  }

  if (format === "pdf") {
    // Use the layout-aware OpenResume parser for PDFs
    return parseCVFromPDF(buffer);
  }

  // For DOCX/DOC and text, extract text then use the regex parser
  let text: string;

  if (format === "docx") {
    text = await extractTextFromDOCX(buffer, { maxLength: 80_000 });
  } else {
    // Plain text fallback
    text = buffer.toString("utf-8");
  }

  if (text.trim().length < 40) {
    throw new Error(
      "Could not extract enough text from this CV. Please upload a clearer document."
    );
  }

  return parseCV(text);
}
