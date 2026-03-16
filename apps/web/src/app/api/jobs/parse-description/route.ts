import { NextResponse } from "next/server";
import { parseJobDescriptionFromFile } from "@/lib/ai-service";
import { extractTextFromPDF } from "@/lib/pdf-parser";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// POST /api/jobs/parse-description - Parse a job description file and return structured data
export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json(
        { success: false, error: "No file provided" },
        { status: 400 }
      );
    }

    // Check file type
    const allowedTypes = [
      "application/pdf",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "text/plain",
    ];

    if (!allowedTypes.includes(file.type)) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid file type. Please upload a PDF, DOC, DOCX, or TXT file.",
        },
        { status: 400 }
      );
    }

    // Check file size (max 10MB)
    if (file.size > 10 * 1024 * 1024) {
      return NextResponse.json(
        { success: false, error: "File size must be less than 10MB" },
        { status: 400 }
      );
    }

    // Extract text from file
    let rawText = "";
    const buffer = Buffer.from(await file.arrayBuffer());

    if (file.type === "application/pdf") {
      try {
        rawText = await extractTextFromPDF(buffer);
      } catch (pdfError) {
        console.error("PDF parsing error:", pdfError);
        return NextResponse.json(
          {
            success: false,
            error: pdfError instanceof Error ? pdfError.message : "Failed to parse PDF file",
          },
          { status: 400 }
        );
      }
    } else if (file.type === "text/plain") {
      rawText = buffer.toString("utf-8");
    } else {
      // For DOC/DOCX, we'll need to handle differently
      // For now, return an error for unsupported formats
      return NextResponse.json(
        {
          success: false,
          error: "DOC/DOCX parsing is not yet supported. Please upload a PDF or TXT file.",
        },
        { status: 400 }
      );
    }

    if (!rawText || rawText.trim().length < 10) {
      return NextResponse.json(
        {
          success: false,
          error: "Could not extract enough text from the file. Please ensure the file contains readable text.",
        },
        { status: 400 }
      );
    }

    // Parse job description using Groq AI
    const parsedData = await parseJobDescriptionFromFile(rawText);

    // Return parsed data along with file info
    return NextResponse.json({
      success: true,
      data: {
        ...parsedData,
        fileName: file.name,
        fileSize: file.size,
        fileType: file.type,
      },
    });
  } catch (error) {
    console.error("Error parsing job description:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to parse job description",
      },
      { status: 500 }
    );
  }
}
