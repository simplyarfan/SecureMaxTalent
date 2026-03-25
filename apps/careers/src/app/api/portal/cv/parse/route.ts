import { NextResponse } from "next/server";
import { parseCVFromBuffer } from "@apex-talent/utils/parsers";
import type { ParsedCVData } from "@apex-talent/utils/parsers";
import { uploadFile } from "@/lib/onedrive";
import { verifyToken } from "@/lib/portal-auth";
import { cookies } from "next/headers";
import { PORTAL_AUTH_COOKIE } from "@apex-talent/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function normalizeParsedData(input: ParsedCVData): ParsedCVData {
  const skills = Array.from(
    new Set((input.skills || []).map((skill) => skill.trim()).filter(Boolean).map((skill) => skill.toLowerCase()))
  ).map((lower) => {
    const original = (input.skills || []).find((skill) => skill.toLowerCase() === lower);
    return original || lower;
  });

  const certifications = Array.from(
    new Set(
      (input.certifications || [])
        .map((cert) => cert.name?.trim())
        .filter(Boolean)
        .map((name) => name.toLowerCase())
    )
  ).map((lowerName) => {
    const original = (input.certifications || []).find(
      (cert) => cert.name?.trim().toLowerCase() === lowerName
    );
    return {
      name: original?.name?.trim() || "",
      issuer: original?.issuer?.trim() || undefined,
      issueDate: original?.issueDate?.trim() || undefined,
      expiryDate: original?.expiryDate?.trim() || undefined,
      credentialId: original?.credentialId?.trim() || undefined,
      credentialUrl: original?.credentialUrl?.trim() || undefined,
    };
  });

  return {
    ...input,
    fullName: input.fullName?.trim() || "Unknown",
    email: input.email?.trim() || "",
    phone: input.phone?.trim() || undefined,
    location: input.location?.trim() || undefined,
    linkedinUrl: input.linkedinUrl?.trim() || undefined,
    portfolioUrl: input.portfolioUrl?.trim() || undefined,
    summary: input.summary?.trim() || undefined,
    currentTitle: input.currentTitle?.trim() || undefined,
    currentCompany: input.currentCompany?.trim() || undefined,
    skills,
    experience: (input.experience || []).filter((entry) => {
      return Boolean(entry.title?.trim() || entry.company?.trim() || entry.description?.trim());
    }),
    education: (input.education || []).filter((entry) => {
      return Boolean(entry.institution?.trim() || entry.degree?.trim());
    }),
    certifications: certifications.filter((cert) => cert.name.length > 1),
  };
}

// POST /api/portal/cv/parse - Parse a CV file and return structured data
export async function POST(request: Request) {
  try {
    // Verify authentication (optional - allows both logged in and guest users)
    let userId: string | null = null;
    try {
      const cookieStore = await cookies();
      const token = cookieStore.get(PORTAL_AUTH_COOKIE.name)?.value;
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

    const buffer = Buffer.from(await file.arrayBuffer());

    let parsedData: ParsedCVData;
    try {
      parsedData = normalizeParsedData(
        await parseCVFromBuffer(buffer, file.name)
      );
    } catch (parseError) {
      console.error("CV parse error:", parseError);
      return NextResponse.json(
        {
          success: false,
          error: parseError instanceof Error ? parseError.message : "Failed to parse CV file",
        },
        { status: 400 }
      );
    }

    // Upload the file to OneDrive for storage
    let resumeUrl = "";
    let storagePath = "";
    try {
      const timestamp = Date.now();
      const sanitizedName = file.name.replace(/[^a-zA-Z0-9.-]/g, "_");
      const prefix = userId ? `candidates/${userId}` : "temp";
      const fileName = `${timestamp}-${sanitizedName}`;

      const uploadResult = await uploadFile(
        buffer,
        fileName,
        `/ParsedCVs/${prefix}`,
        file.type
      );
      resumeUrl = uploadResult.downloadUrl;
      storagePath = uploadResult.folderPath;
    } catch (uploadError) {
      console.error("Error uploading CV to OneDrive:", uploadError);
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
