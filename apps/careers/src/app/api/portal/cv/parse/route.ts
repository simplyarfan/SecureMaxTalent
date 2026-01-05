import { NextResponse } from "next/server";
import { parseCV } from "@/lib/cv-parser";
import { extractTextFromPDF } from "@/lib/pdf-parser";
import { createClient } from "@supabase/supabase-js";
import { verifyToken } from "@/lib/portal-auth";
import { cookies } from "next/headers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Lazy initialize Supabase client
function getSupabaseClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL || "",
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ""
  );
}

// POST /api/portal/cv/parse - Parse a CV file and return structured data
export async function POST(request: Request) {
  try {
    // Verify authentication (optional - allows both logged in and guest users)
    let userId: string | null = null;
    try {
      const cookieStore = await cookies();
      const token = cookieStore.get("portal_token")?.value;
      if (token) {
        const user = await verifyToken(token);
        // Access accountId from the token payload (id field in JWT corresponds to accountId)
        const userAccountId = user?.accountId;
        userId = typeof userAccountId === "string" ? userAccountId : null;
      }
    } catch {
      // Continue without auth - guest upload
    }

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
    let cvText = "";
    const buffer = Buffer.from(await file.arrayBuffer());

    if (file.type === "application/pdf") {
      try {
        cvText = await extractTextFromPDF(buffer);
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
      cvText = buffer.toString("utf-8");
    } else {
      // For DOC/DOCX, return an error for now
      return NextResponse.json(
        {
          success: false,
          error: "DOC/DOCX parsing is not yet supported. Please upload a PDF file.",
        },
        { status: 400 }
      );
    }

    if (!cvText || cvText.trim().length < 50) {
      return NextResponse.json(
        {
          success: false,
          error: "Could not extract enough text from the file. Please ensure the file contains readable text.",
        },
        { status: 400 }
      );
    }

    // Parse CV using AI
    const parsedData = await parseCV(cvText);

    // Upload the file to Supabase Storage
    let resumeUrl = "";
    let storagePath = "";
    try {
      // Generate a unique path with timestamp to avoid collisions
      const timestamp = Date.now();
      const sanitizedName = file.name.replace(/[^a-zA-Z0-9.-]/g, "_");
      const prefix = userId ? `candidates/${userId}` : "temp";
      storagePath = `${prefix}/${timestamp}-${sanitizedName}`;

      const supabase = getSupabaseClient();
      const { data, error } = await supabase.storage
        .from("resumes")
        .upload(storagePath, file, {
          contentType: file.type,
          upsert: false,
        });

      if (error) {
        console.error("Supabase upload error:", error);
      } else if (data) {
        // Get public URL
        const { data: urlData } = supabase.storage
          .from("resumes")
          .getPublicUrl(storagePath);
        resumeUrl = urlData.publicUrl;
        console.log(`[CV Upload] Uploaded resume to: ${resumeUrl}`);
      }
    } catch (uploadError) {
      console.error("Error uploading CV to storage:", uploadError);
      // Continue without failing - file storage is optional
    }

    // Return parsed data along with file info for storage
    return NextResponse.json({
      success: true,
      data: {
        ...parsedData,
        fileName: file.name,
        fileSize: file.size,
        fileType: file.type,
        resumeUrl,
        resumeStoragePath: storagePath,
      },
    });
  } catch (error) {
    console.error("Error parsing CV:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to parse CV",
      },
      { status: 500 }
    );
  }
}
