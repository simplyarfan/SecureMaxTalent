import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { getSession } from "@/lib/portal-auth";
import prisma from "@/lib/db";
import {
  parseCVFromBuffer,
  validateCVContent,
  extractTextFromPDF,
  extractTextFromDOCX,
} from "@apex-talent/utils/parsers";
import type { ParsedCVData, CVValidationResult } from "@apex-talent/utils/parsers";
import { uploadCandidateFile, deleteFile } from "@/lib/onedrive";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Helper to safely parse dates from AI output
function parseDate(dateStr: string | undefined | null): Date | null {
  if (!dateStr) return null;

  // Handle "Present", "Current", "Now" etc.
  const currentKeywords = ["present", "current", "now", "ongoing", "today"];
  if (currentKeywords.some(k => dateStr.toLowerCase().includes(k))) {
    return null; // Will be handled by isCurrent flag
  }

  const date = new Date(dateStr);
  // Check if date is valid
  if (isNaN(date.getTime())) {
    return null;
  }
  return date;
}

// Helper to check if job is current based on endDate string
function isCurrentJob(endDateStr: string | undefined | null, isCurrent?: boolean): boolean {
  if (isCurrent === true) return true;
  if (!endDateStr) return false;

  const currentKeywords = ["present", "current", "now", "ongoing", "today"];
  return currentKeywords.some(k => endDateStr.toLowerCase().includes(k));
}

// Helper to normalize skills (remove version numbers, clean up)
function normalizeSkills(skills: string[]): string[] {
  return skills.map(skill => {
    // Remove version numbers in parentheses: "React (18)" -> "React"
    let normalized = skill.replace(/\s*\([^)]*\d+[^)]*\)/g, "").trim();
    // Remove version numbers after name: "React 18" -> "React" (but keep "OAuth 2.0")
    normalized = normalized.replace(/\s+v?\d+(\.\d+)*$/i, "").trim();
    // Keep it concise - max 30 chars
    if (normalized.length > 30) {
      normalized = normalized.substring(0, 30).trim();
    }
    return normalized;
  }).filter((skill, index, self) =>
    // Remove duplicates (case-insensitive)
    skill.length > 0 && self.findIndex(s => s.toLowerCase() === skill.toLowerCase()) === index
  );
}

// POST /api/portal/my-profile/cv - Upload and parse CV, save to profile
export async function POST(request: Request) {
  try {
    const session = await getSession();

    if (!session) {
      return NextResponse.json(
        { success: false, error: "Not authenticated" },
        { status: 401 }
      );
    }

    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    const parseOnly = formData.get("parseOnly") === "true";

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

    // Get file buffer
    const buffer = Buffer.from(await file.arrayBuffer());

    // Single parsing pipeline for all supported document types:
    // extract text -> validate -> parse with regex parser.
    let parsedData: ParsedCVData;
    let cvText = "";
    let validation: CVValidationResult = {
      isValid: true,
      confidence: "high",
      detectedType: "cv",
      details: {
        hasEmail: true,
        hasPhone: false,
        hasWorkExperience: true,
        hasEducation: true,
        hasSkills: true,
        hasCVSectionHeaders: true,
        hasNegativeIndicators: false,
        textLength: 0,
        cvScore: 100,
      },
    };

    if (file.type === "application/pdf") {
      try {
        cvText = await extractTextFromPDF(buffer, { maxLength: 80_000 });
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
    } else if (
      file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
      file.type === "application/msword"
    ) {
      try {
        cvText = await extractTextFromDOCX(buffer, { maxLength: 80_000 });
      } catch (docxError) {
        console.error("DOCX parsing error:", docxError);
        return NextResponse.json(
          {
            success: false,
            error: docxError instanceof Error ? docxError.message : "Failed to parse DOCX file",
          },
          { status: 400 }
        );
      }
    } else if (file.type === "text/plain") {
      cvText = buffer.toString("utf-8");
    } else {
      return NextResponse.json(
        {
          success: false,
          error: "Unsupported file type. Please upload a PDF, DOC, DOCX, or TXT file.",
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

    // Validate the document is actually a CV before proceeding.
    validation = validateCVContent(cvText);
    if (!validation.isValid) {
      const typeLabels: Record<string, string> = {
        invoice: "an invoice or billing document",
        cover_letter: "a cover letter",
        letter: "a letter of recommendation",
        appreciation: "an appreciation letter or certificate",
        recommendation: "a recommendation letter",
        proposal: "a proposal document",
        contract: "a contract or agreement",
        report: "a report",
        other: "not a CV/resume",
      };
      const detectedLabel = typeLabels[validation.detectedType] || "not a CV/resume";

      return NextResponse.json(
        {
          success: false,
          error: validation.message || `This document appears to be ${detectedLabel}. Please upload your CV/resume containing your work experience, education, and contact information.`,
          code: "INVALID_CV",
          detectedType: validation.detectedType,
          confidence: validation.confidence,
          details: validation.details,
        },
        { status: 400 }
      );
    }

    try {
      parsedData = await parseCVFromBuffer(buffer, file.name);
    } catch (parseError) {
      console.error("CV parsing error:", parseError);
      return NextResponse.json(
        {
          success: false,
          error: parseError instanceof Error ? parseError.message : "Failed to parse CV",
        },
        { status: 500 }
      );
    }

    // If parseOnly is true, just return the parsed data for user review (NO SAVING)
    if (parseOnly) {
      return NextResponse.json({
        success: true,
        data: {
          parsed: parsedData,
          validation: {
            isValid: validation.isValid,
            confidence: validation.confidence,
            detectedType: validation.detectedType,
          },
          fileName: file.name,
          fileSize: file.size,
          fileType: file.type,
        },
      });
    }

    // Check if user provided edited data to save (from review step)
    const providedParsedData = formData.get("parsedData") as string | null;
    if (providedParsedData) {
      try {
        const editedData = JSON.parse(providedParsedData) as ParsedCVData;
        // Use user-edited data instead of auto-parsed data
        parsedData = editedData;
        console.log("[CV Upload] Using user-reviewed parsed data");
      } catch (jsonError) {
        console.error("[CV Upload] Failed to parse provided data:", jsonError);
        // Fall back to auto-parsed data
      }
    }

    // Upload the file to OneDrive Storage
    let resumeUrl = "";
    let storagePath = "";
    try {
      // Delete old CV if exists
      const account = await prisma.candidateAccount.findUnique({
        where: { id: session.accountId },
        select: { resumeStoragePath: true },
      });

      if (account?.resumeStoragePath) {
        try {
          await deleteFile(account.resumeStoragePath);
        } catch (deleteError) {
          console.error("Error deleting old CV:", deleteError);
          // Continue anyway - old file may not exist
        }
      }

      // Upload new CV to OneDrive
      const uploadResult = await uploadCandidateFile(
        buffer,
        file.name,
        session.accountId,
        "cv",
        file.type
      );

      storagePath = uploadResult.fileId;
      resumeUrl = uploadResult.downloadUrl;
      console.log(`[CV Upload] Uploaded resume to OneDrive: ${uploadResult.webUrl}`);
    } catch (uploadError) {
      console.error("Error uploading CV to OneDrive:", uploadError);
      // Continue with profile update even if upload fails
      // The parsed data will still be saved
    }

    // Update account with parsed data and CV info
    const updateData: Record<string, unknown> = {
      resumeUrl,
      resumeFileName: file.name,
      resumeStoragePath: storagePath,
      parsedData: parsedData,
    };

    // Optionally update profile fields from parsed CV
    if (parsedData.fullName && parsedData.fullName !== "Unknown") {
      // Only update if current name is empty or is "Unknown"
      const currentAccount = await prisma.candidateAccount.findUnique({
        where: { id: session.accountId },
        select: { fullName: true },
      });
      if (!currentAccount?.fullName || currentAccount.fullName === "Unknown") {
        updateData.fullName = parsedData.fullName;
      }
    }
    if (parsedData.phone) updateData.phone = parsedData.phone;
    if (parsedData.location) updateData.location = parsedData.location;
    if (parsedData.linkedinUrl) updateData.linkedinUrl = parsedData.linkedinUrl;
    if (parsedData.portfolioUrl) updateData.portfolioUrl = parsedData.portfolioUrl;
    if (parsedData.skills?.length > 0) updateData.skills = normalizeSkills(parsedData.skills);
    if (parsedData.experienceYears) {
      // Convert to number - AI may return strings like "Present" or "5+ years"
      const years = typeof parsedData.experienceYears === 'number'
        ? parsedData.experienceYears
        : parseInt(String(parsedData.experienceYears).replace(/[^0-9]/g, ''), 10);
      if (!isNaN(years) && years > 0 && years < 100) {
        updateData.experienceYears = years;
      }
    }
    if (parsedData.currentTitle) updateData.currentTitle = parsedData.currentTitle;
    if (parsedData.currentCompany) updateData.currentCompany = parsedData.currentCompany;
    if (parsedData.summary) updateData.summary = parsedData.summary;

    const updatedAccount = await prisma.candidateAccount.update({
      where: { id: session.accountId },
      data: updateData,
    });

    // Track any partial failures for user feedback
    const warnings: string[] = [];

    // Save education entries from parsed CV
    if (parsedData.education && parsedData.education.length > 0) {
      try {
        // Delete existing and create new
        await prisma.candidateAccountEducation.deleteMany({
          where: { accountId: session.accountId },
        });

        await prisma.candidateAccountEducation.createMany({
          data: parsedData.education.map((edu: {
            institution: string;
            degree?: string;
            field?: string;
            startDate?: string;
            endDate?: string;
            grade?: string;
            achievements?: string[];
          }) => ({
            accountId: session.accountId,
            institution: edu.institution || "Unknown",
            degree: edu.degree || null,
            field: edu.field || null,
            startDate: parseDate(edu.startDate),
            endDate: parseDate(edu.endDate),
            grade: edu.grade || null,
            achievements: edu.achievements || [],
          })),
        });
      } catch (eduError) {
        console.error("Error saving education from CV:", eduError);
        warnings.push("Could not save education history. You can add it manually in your profile.");
      }
    }

    // Save experience entries from parsed CV
    if (parsedData.experience && parsedData.experience.length > 0) {
      try {
        await prisma.candidateAccountExperience.deleteMany({
          where: { accountId: session.accountId },
        });

        await prisma.candidateAccountExperience.createMany({
          data: parsedData.experience.map((exp: {
            title: string;
            company: string;
            location?: string;
            startDate?: string;
            endDate?: string;
            isCurrent?: boolean;
            description?: string;
            achievements?: string[];
            skills?: string[];
          }) => ({
            accountId: session.accountId,
            title: exp.title || "Unknown",
            company: exp.company || "Unknown",
            location: exp.location || null,
            startDate: parseDate(exp.startDate),
            endDate: parseDate(exp.endDate),
            isCurrent: isCurrentJob(exp.endDate, exp.isCurrent),
            description: exp.description || null,
            achievements: exp.achievements || [],
            skills: exp.skills || [],
          })),
        });
      } catch (expError) {
        console.error("Error saving experience from CV:", expError);
        warnings.push("Could not save work experience. You can add it manually in your profile.");
      }
    }

    // Save certifications from parsed CV
    if (parsedData.certifications && parsedData.certifications.length > 0) {
      try {
        await prisma.candidateAccountCertification.deleteMany({
          where: { accountId: session.accountId },
        });

        await prisma.candidateAccountCertification.createMany({
          data: parsedData.certifications.map((cert: {
            name: string;
            issuer?: string;
            date?: string;
            expiryDate?: string;
            credentialId?: string;
            credentialUrl?: string;
          }) => ({
            accountId: session.accountId,
            name: cert.name || "Unknown",
            issuer: cert.issuer || null,
            issueDate: parseDate(cert.date),
            expiryDate: parseDate(cert.expiryDate),
            credentialId: cert.credentialId || null,
            credentialUrl: cert.credentialUrl || null,
          })),
        });
      } catch (certError) {
        console.error("Error saving certifications from CV:", certError);
        warnings.push("Could not save certifications. You can add them manually in your profile.");
      }
    }

    // Fetch the complete updated profile
    const profile = await prisma.candidateAccount.findUnique({
      where: { id: session.accountId },
      include: {
        education: { orderBy: { endDate: "desc" } },
        experience: { orderBy: { endDate: "desc" } },
        certifications: { orderBy: { issueDate: "desc" } },
      },
    });

    // Sync profile data to Candidate record for HR visibility
    const company = await prisma.company.findFirst();
    if (company && profile) {
      try {
        // Check if Candidate record exists - first by accountId, then by email (unique constraint)
        let existingCandidate = await prisma.candidate.findFirst({
          where: {
            accountId: session.accountId,
            companyId: company.id,
          },
        });

        // If not found by accountId, check by email (may exist from HR adding manually)
        if (!existingCandidate) {
          existingCandidate = await prisma.candidate.findFirst({
            where: {
              email: profile.email.toLowerCase(),
              companyId: company.id,
            },
          });
        }

        const candidateData = {
          fullName: profile.fullName,
          email: profile.email,
          phone: profile.phone,
          location: profile.location,
          linkedinUrl: profile.linkedinUrl,
          portfolioUrl: profile.portfolioUrl,
          skills: profile.skills || [],
          experienceYears: profile.experienceYears,
          currentTitle: profile.currentTitle,
          currentCompany: profile.currentCompany,
          summary: profile.summary,
          resumeUrl: profile.resumeUrl,
          resumeFileName: profile.resumeFileName,
          resumeStoragePath: profile.resumeStoragePath, // OneDrive file ID for CV viewing
          accountId: session.accountId, // Link to the CandidateAccount
        };

        if (existingCandidate) {
          await prisma.candidate.update({
            where: { id: existingCandidate.id },
            data: candidateData,
          });
        } else {
          await prisma.candidate.create({
            data: {
              ...candidateData,
              companyId: company.id,
              source: "Careers Portal",
            },
          });
        }
      } catch (syncError) {
        // Log but don't fail the CV upload if Candidate sync fails
        console.error("Error syncing to Candidate record:", syncError);
      }
    }

    return NextResponse.json({
      success: true,
      warnings: warnings.length > 0 ? warnings : undefined,
      data: {
        profile: {
          id: profile?.id,
          fullName: profile?.fullName,
          phone: profile?.phone,
          location: profile?.location,
          linkedinUrl: profile?.linkedinUrl,
          portfolioUrl: profile?.portfolioUrl,
          skills: profile?.skills,
          experienceYears: profile?.experienceYears,
          currentTitle: profile?.currentTitle,
          currentCompany: profile?.currentCompany,
          summary: profile?.summary,
          resumeUrl: profile?.resumeUrl,
          resumeFileName: profile?.resumeFileName,
          education: profile?.education,
          experience: profile?.experience,
          certifications: profile?.certifications,
        },
        parsed: parsedData,
      },
    });
  } catch (error) {
    console.error("Error uploading CV:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to upload CV",
      },
      { status: 500 }
    );
  }
}

// DELETE /api/portal/my-profile/cv - Remove CV from profile
export async function DELETE() {
  try {
    const session = await getSession();

    if (!session) {
      return NextResponse.json(
        { success: false, error: "Not authenticated" },
        { status: 401 }
      );
    }

    const account = await prisma.candidateAccount.findUnique({
      where: { id: session.accountId },
      select: { resumeStoragePath: true },
    });

    // Delete from OneDrive storage
    if (account?.resumeStoragePath) {
      try {
        await deleteFile(account.resumeStoragePath);
      } catch (deleteError) {
        console.error("Error deleting CV from OneDrive:", deleteError);
        // Continue anyway - file may not exist
      }
    }

    // Clear CV fields from account
    await prisma.candidateAccount.update({
      where: { id: session.accountId },
      data: {
        resumeUrl: null,
        resumeFileName: null,
        resumeStoragePath: null,
        parsedData: Prisma.DbNull,
      },
    });

    return NextResponse.json({
      success: true,
      message: "CV removed from profile",
    });
  } catch (error) {
    console.error("Error removing CV:", error);
    return NextResponse.json(
      { success: false, error: "Failed to remove CV" },
      { status: 500 }
    );
  }
}
