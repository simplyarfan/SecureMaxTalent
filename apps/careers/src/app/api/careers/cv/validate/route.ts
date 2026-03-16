import { NextResponse } from "next/server";
import {
  parseCVFromBuffer,
  validateCVContent,
  extractTextFromPDF,
  extractTextFromDOCX,
} from "@apex-talent/utils/parsers";
import type { CVValidationResult, ParsedCVData } from "@apex-talent/utils/parsers";

// Max file size: 10MB
const MAX_FILE_SIZE = 10 * 1024 * 1024;

// Allowed file types for CV
const ALLOWED_CV_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];

/**
 * POST /api/careers/cv/validate - Fast CV validation (no AI, regex-based)
 *
 * This endpoint quickly validates if a document looks like a CV/resume
 * without doing full AI parsing. Used for immediate feedback on file selection.
 */
export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const cv = formData.get("cv") as File | null;

    if (!cv) {
      return NextResponse.json(
        { success: false, error: "No file provided" },
        { status: 400 }
      );
    }

    // Validate file size
    if (cv.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { success: false, error: "File size exceeds 10MB limit" },
        { status: 400 }
      );
    }

    // Validate file type
    if (!ALLOWED_CV_TYPES.includes(cv.type)) {
      return NextResponse.json(
        { success: false, error: "File must be a PDF, DOC, or DOCX" },
        { status: 400 }
      );
    }

    // Get file buffer
    const arrayBuffer = await cv.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    let cvText: string | null = null;
    try {
      if (cv.type === "application/pdf") {
        cvText = await extractTextFromPDF(buffer, { maxLength: 80_000 });
      } else if (
        cv.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
        cv.type === "application/msword"
      ) {
        cvText = await extractTextFromDOCX(buffer, { maxLength: 80_000 });
      }
    } catch (extractError) {
      console.error("[CV Validate] Failed to extract text:", extractError);
      return NextResponse.json(
        {
          success: false,
          error: "Could not read the document. Please try a different file.",
          code: "EXTRACTION_ERROR"
        },
        { status: 400 }
      );
    }

    // Check if we got any text
    if (!cvText || cvText.trim().length < 50) {
      return NextResponse.json(
        {
          success: false,
          error: "The document appears to be empty or contains very little text.",
          code: "EMPTY_DOCUMENT"
        },
        { status: 400 }
      );
    }

    // Fast CV validation using regex patterns
    const validation = validateCVContent(cvText);

    if (!validation.isValid) {
      const typeLabels: Record<string, string> = {
        invoice: "an invoice or billing document",
        cover_letter: "a cover letter",
        letter: "a letter of recommendation",
        other: "not a CV/resume",
      };
      const detectedLabel = typeLabels[validation.detectedType] || "not a CV/resume";

      return NextResponse.json({
        success: false,
        error: validation.message || `This document appears to be ${detectedLabel}. Please upload your CV/resume containing your work experience, education, and contact information.`,
        code: "INVALID_CV",
        detectedType: validation.detectedType,
        confidence: validation.confidence,
        details: validation.details,
      }, { status: 400 });
    }

    // Parse to extract structured data using layout-aware parser
    let parsedData: ParsedCVData | null = null;
    try {
      parsedData = await parseCVFromBuffer(buffer, cv.name);
    } catch (parseError) {
      console.error("[CV Validate] Failed to parse CV:", parseError);
      // Continue without parsed data - validation passed, parsing is optional
    }

    // Return validation result with parsed data for user review
    return NextResponse.json({
      success: true,
      data: {
        isValid: true,
        confidence: validation.confidence,
        detectedType: validation.detectedType,
        details: validation.details,
        // Include parsed data so user can review before submission
        parsed: parsedData,
      },
    });
  } catch (error) {
    console.error("[CV Validate] Error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to validate document" },
      { status: 500 }
    );
  }
}
