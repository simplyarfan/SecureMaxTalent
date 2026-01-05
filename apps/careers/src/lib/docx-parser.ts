// DOCX Parser using mammoth
// Extracts text from DOCX files for CV parsing

import mammoth from "mammoth";

/**
 * Extract text from a DOCX file buffer
 * @param buffer - Buffer containing the DOCX file data
 * @returns Extracted text content
 */
export async function extractTextFromDOCX(buffer: Buffer): Promise<string> {
  try {
    const result = await mammoth.extractRawText({ buffer });
    return result.value || "";
  } catch (error) {
    console.error("[DOCX Parser] Error extracting text:", error);
    throw new Error("Failed to extract text from DOCX file");
  }
}
