import { extractText } from "unpdf";

/**
 * Extract text from a PDF buffer
 * @param buffer - The PDF file as a Buffer
 * @returns Promise<string> - The extracted text
 */
export async function extractTextFromPDF(buffer: Buffer): Promise<string> {
  try {
    // Convert Buffer to Uint8Array for unpdf
    const uint8Array = new Uint8Array(buffer);

    // Extract text using unpdf
    const { text } = await extractText(uint8Array, { mergePages: true });

    if (!text || text.trim().length === 0) {
      throw new Error("No text content found in PDF");
    }

    return text.trim();
  } catch (error) {
    console.error("PDF extraction error:", error);
    throw new Error(
      error instanceof Error
        ? `Failed to parse PDF: ${error.message}`
        : "Failed to parse PDF file"
    );
  }
}
