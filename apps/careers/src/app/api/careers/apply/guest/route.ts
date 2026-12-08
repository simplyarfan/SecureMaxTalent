import { NextResponse, after } from "next/server";
import prisma from "@/lib/db";
import {
  notifyNewApplication,
  getUsersToNotifyForJob,
} from "@/lib/notifications";
import { uploadApplicationFile, generateVisitorId } from "@/lib/onedrive";
import { sendApplicationReceivedEmail } from "@/lib/smtp-email";
import { DocumentType, ApplicationSource } from "@prisma/client";
import {
  parseCVFromBuffer,
  validateCVContent,
  extractTextFromPDF,
  extractTextFromDOCX,
} from "@apex-talent/utils/parsers";
import type { ParsedCVData } from "@apex-talent/utils/parsers";
import {
  checkRateLimit,
  createRateLimitKey,
  createRateLimitHeaders,
  RATE_LIMIT_PRESETS,
} from "@/lib/rate-limit";

// CORS headers for cross-origin requests from careers app
const corsHeaders = {
  "Access-Control-Allow-Origin": process.env.NEXT_PUBLIC_CAREERS_URL || "http://localhost:3000",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Allow-Credentials": "true",
};

// Handle OPTIONS preflight request
export async function OPTIONS() {
  return new NextResponse(null, { status: 200, headers: corsHeaders });
}

// Max file size: 10MB
const MAX_FILE_SIZE = 10 * 1024 * 1024;

// Allowed file types for CV
const ALLOWED_CV_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];

// Helper function to parse date strings (same as portal apply route)
function parseDate(dateStr: string | undefined | null): Date | null {
  if (!dateStr) return null;

  // Try MM/YYYY format
  const mmYYYY = dateStr.match(/^(\d{1,2})\/(\d{4})$/);
  if (mmYYYY) {
    const month = parseInt(mmYYYY[1]) - 1;
    const year = parseInt(mmYYYY[2]);
    return new Date(year, month, 1);
  }

  // Try YYYY-MM format
  const yyyyMM = dateStr.match(/^(\d{4})-(\d{1,2})$/);
  if (yyyyMM) {
    const year = parseInt(yyyyMM[1]);
    const month = parseInt(yyyyMM[2]) - 1;
    return new Date(year, month, 1);
  }

  // Try Month YYYY format
  const monthYear = dateStr.match(/^([A-Za-z]+)\s+(\d{4})$/);
  if (monthYear) {
    const monthNames = ['january', 'february', 'march', 'april', 'may', 'june',
                        'july', 'august', 'september', 'october', 'november', 'december'];
    const monthName = monthYear[1].toLowerCase();
    const monthIndex = monthNames.findIndex(m => m.startsWith(monthName.slice(0, 3)));
    if (monthIndex !== -1) {
      return new Date(parseInt(monthYear[2]), monthIndex, 1);
    }
  }

  // Try standard Date parsing as fallback
  const parsed = new Date(dateStr);
  if (!isNaN(parsed.getTime())) {
    return parsed;
  }

  return null;
}

/**
 * POST /api/careers/apply/guest - Submit anonymous/guest job application
 *
 * This endpoint allows anyone to apply for a job without creating an account.
 * A Candidate record is created with structured experience, education, and
 * certification records (same as portal apply route). The candidate has no
 * accountId since they haven't registered.
 *
 * If the email matches an existing registered candidate for this company,
 * we link the application to that candidate instead.
 *
 * Body (FormData):
 * - jobId: string (required)
 * - fullName: string (required)
 * - email: string (required) - Contact email for updates
 * - cv: File (required) - PDF, DOC, or DOCX
 * - additionalNote: string (optional) - Free-form note from applicant (max 2000 chars)
 * - source: string (optional) - How they found the job
 * - reviewedData: string (optional) - JSON string of user-reviewed parsed CV data (from split-view)
 */
export async function POST(request: Request) {
  try {
    // Rate limit guest applications - use "heavy" preset (10 per minute) since it involves file upload
    const rateLimitKey = createRateLimitKey(request, "guest-apply");
    const rateLimitResult = checkRateLimit(rateLimitKey, RATE_LIMIT_PRESETS.heavy);

    if (!rateLimitResult.success) {
      return NextResponse.json(
        { success: false, error: "Too many application attempts. Please try again later." },
        { status: 429, headers: { ...corsHeaders, ...createRateLimitHeaders(rateLimitResult) } }
      );
    }

    // Parse form data
    const formData = await request.formData();
    const jobId = formData.get("jobId") as string | null;
    const fullName = formData.get("fullName") as string | null;
    const email = formData.get("email") as string | null;
    const cv = formData.get("cv") as File | null;
    const additionalNote = formData.get("additionalNote") as string | null;
    const source = formData.get("source") as string | null;
    const reviewedDataRaw = formData.get("reviewedData") as string | null;

    // Validate required fields
    if (!jobId) {
      return NextResponse.json(
        { success: false, error: "Job ID is required" },
        { status: 400, headers: corsHeaders }
      );
    }

    if (!fullName || fullName.trim().length < 2) {
      return NextResponse.json(
        { success: false, error: "Full name is required (minimum 2 characters)" },
        { status: 400, headers: corsHeaders }
      );
    }

    if (!email || !isValidEmail(email)) {
      return NextResponse.json(
        { success: false, error: "Valid email address is required" },
        { status: 400, headers: corsHeaders }
      );
    }

    // Check if this email has a registered account - if so, they should login instead
    const existingAccount = await prisma.candidateAccount.findUnique({
      where: { email: email.toLowerCase() },
    });

    if (existingAccount) {
      return NextResponse.json(
        {
          success: false,
          error: "An account with this email already exists. Please sign in to apply.",
          code: "ACCOUNT_EXISTS",
        },
        { status: 409, headers: corsHeaders }
      );
    }

    if (!cv) {
      return NextResponse.json(
        { success: false, error: "CV/Resume is required" },
        { status: 400, headers: corsHeaders }
      );
    }

    // Validate CV file
    if (cv.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { success: false, error: "CV file size exceeds 10MB limit" },
        { status: 400, headers: corsHeaders }
      );
    }

    if (!ALLOWED_CV_TYPES.includes(cv.type)) {
      return NextResponse.json(
        { success: false, error: "CV must be a PDF, DOC, or DOCX file" },
        { status: 400, headers: corsHeaders }
      );
    }

    // Get the job to verify it exists and is open
    const job = await prisma.job.findUnique({
      where: { id: jobId },
      select: {
        id: true,
        title: true,
        companyId: true,
        status: true,
        location: true,
        company: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    if (!job) {
      return NextResponse.json(
        { success: false, error: "Job not found" },
        { status: 404, headers: corsHeaders }
      );
    }

    if (job.status !== "ACTIVE") {
      return NextResponse.json(
        { success: false, error: "This job is no longer accepting applications" },
        { status: 400, headers: corsHeaders }
      );
    }

    // Check if this email has already applied for this job (check both candidate and legacy guest paths)
    const existingApplication = await prisma.application.findFirst({
      where: {
        jobId,
        OR: [
          {
            candidate: {
              email: email.toLowerCase(),
            },
          },
          {
            guestApplicant: {
              email: email.toLowerCase(),
            },
          },
        ],
      },
    });

    if (existingApplication) {
      return NextResponse.json(
        { success: false, error: "You have already applied for this position" },
        { status: 409, headers: corsHeaders }
      );
    }

    // Check if there's an existing registered candidate with this email for this company
    const existingCandidate = await prisma.candidate.findFirst({
      where: {
        email: email.toLowerCase(),
        companyId: job.companyId,
      },
      include: {
        experience: true,
        education: true,
        certifications: true,
      },
    });

    // Generate visitor ID for file storage
    const visitorId = generateVisitorId();

    // Get file buffer for upload and parsing
    const arrayBuffer = await cv.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // Upload CV to OneDrive (non-blocking — application proceeds even if upload fails)
    let cvDocument: { id: string; downloadUrl: string | null } | null = null;
    try {
      const uploadResult = await uploadApplicationFile(
        buffer,
        cv.name,
        jobId,
        visitorId,
        "cv",
        cv.type
      );

      // Create Document record
      cvDocument = await prisma.document.create({
        data: {
          oneDriveId: uploadResult.fileId,
          fileName: uploadResult.fileName,
          fileSize: uploadResult.fileSize,
          mimeType: uploadResult.mimeType,
          webUrl: uploadResult.webUrl,
          downloadUrl: uploadResult.downloadUrl,
          folderPath: uploadResult.folderPath,
          documentType: "CV" as DocumentType,
        },
      });
    } catch (uploadError) {
      console.error(
        "[Guest Apply] OneDrive upload failed (non-blocking):",
        uploadError instanceof Error ? uploadError.message : uploadError,
        { fileName: cv.name, fileSize: cv.size, jobId, visitorId }
      );
      // Continue without the document — the parsed structured data is the valuable part
    }

    // Use user-reviewed data if provided (from split-view), otherwise parse server-side
    let parsedCVData: ParsedCVData | null = null;
    if (reviewedDataRaw) {
      try {
        parsedCVData = JSON.parse(reviewedDataRaw) as ParsedCVData;
      } catch (jsonErr) {
        console.error("[Guest Apply] Failed to parse reviewedData JSON:", jsonErr);
        // Fall through to server-side parsing
      }
    }

    if (!parsedCVData) {
      // Server-side parsing as fallback
      try {
        let cvText = "";
        if (cv.type === "application/pdf") {
          cvText = await extractTextFromPDF(buffer, { maxLength: 80_000 });
        } else if (
          cv.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
          cv.type === "application/msword"
        ) {
          cvText = await extractTextFromDOCX(buffer, { maxLength: 80_000 });
        }

        if (cvText.trim().length >= 50) {
          const validation = validateCVContent(cvText);
          if (validation.isValid) {
            parsedCVData = await parseCVFromBuffer(buffer, cv.name);
          }
        }
      } catch (parseError) {
        // CV parsing failure shouldn't block the application
        console.error("[Guest Apply] CV parsing failed (non-blocking):", parseError);
      }
    }

    let application;

    // Validate additional note length
    if (additionalNote && additionalNote.length > 2000) {
      return NextResponse.json(
        { success: false, error: "Additional note must be 2000 characters or less" },
        { status: 400, headers: corsHeaders }
      );
    }

    if (existingCandidate) {
      // Link to existing candidate - they have a profile but are applying as guest
      // This helps maintain data consistency

      // Create profile snapshot for existing candidate
      const profileSnapshot = {
        fullName: existingCandidate.fullName,
        email: existingCandidate.email,
        phone: existingCandidate.phone,
        location: existingCandidate.location,
        linkedinUrl: existingCandidate.linkedinUrl,
        portfolioUrl: existingCandidate.portfolioUrl,
        skills: existingCandidate.skills,
        experienceYears: existingCandidate.experienceYears,
        currentTitle: existingCandidate.currentTitle,
        currentCompany: existingCandidate.currentCompany,
        summary: existingCandidate.summary,
        resumeUrl: cvDocument?.downloadUrl || null,
        resumeFileName: cv.name,
        experience: existingCandidate.experience?.map((exp) => ({
          title: exp.title,
          company: exp.company,
          location: exp.location,
          startDate: exp.startDate?.toISOString(),
          endDate: exp.endDate?.toISOString(),
          isCurrent: exp.isCurrent,
          description: exp.description,
          achievements: exp.achievements,
          skills: exp.skills,
        })) || [],
        education: existingCandidate.education?.map((edu) => ({
          institution: edu.institution,
          degree: edu.degree,
          field: edu.field,
          startDate: edu.startDate?.toISOString(),
          endDate: edu.endDate?.toISOString(),
          grade: edu.grade,
          achievements: edu.achievements,
        })) || [],
        certifications: existingCandidate.certifications?.map((cert) => ({
          name: cert.name,
          issuer: cert.issuer,
          issueDate: cert.issueDate?.toISOString(),
          expiryDate: cert.expiryDate?.toISOString(),
          credentialId: cert.credentialId,
          credentialUrl: cert.credentialUrl,
        })) || [],
        snapshotAt: new Date().toISOString(),
      };

      application = await prisma.application.create({
        data: {
          candidateId: existingCandidate.id,
          jobId,
          status: "NEW",
          resumeUrl: cvDocument?.downloadUrl || null,
          resumeFileName: cv.name,
          profileSnapshot: JSON.parse(JSON.stringify(profileSnapshot)),
          coverLetter: additionalNote || null,
          source: ApplicationSource.GUEST,
          sourceDetail: source || "Guest Application (Matched to Candidate)",
          appliedViaPortal: false,
          ...(cvDocument ? { documents: { connect: { id: cvDocument.id } } } : {}),
        },
      });
    } else {
      // Create a new Candidate record with structured data (same pattern as portal apply)
      // Guest candidates have NO accountId since they haven't registered
      const candidate = await prisma.candidate.create({
        data: {
          fullName: fullName.trim(),
          email: email.toLowerCase(),
          companyId: job.companyId,
          source: "Guest",
          // No accountId for guest applicants

          // Parsed CV data
          phone: parsedCVData?.phone || null,
          location: parsedCVData?.location || null,
          linkedinUrl: parsedCVData?.linkedinUrl || null,
          portfolioUrl: parsedCVData?.portfolioUrl || null,
          skills: parsedCVData?.skills || [],
          experienceYears: parsedCVData?.experienceYears || null,
          currentTitle: parsedCVData?.currentTitle || null,
          currentCompany: parsedCVData?.currentCompany || null,
          summary: parsedCVData?.summary || null,
          parsedData: parsedCVData ? JSON.parse(JSON.stringify({
            ...parsedCVData,
            parsedAt: new Date().toISOString(),
          })) : undefined,

          // Resume file info
          resumeUrl: cvDocument?.downloadUrl || null,
          resumeFileName: cv.name,

          // Create structured experience records
          experience: parsedCVData?.experience?.length
            ? {
                create: parsedCVData.experience
                  .filter((exp) => exp.company && exp.title)
                  .map((exp) => ({
                    title: exp.title,
                    company: exp.company,
                    location: exp.location || null,
                    startDate: parseDate(exp.startDate),
                    endDate: parseDate(exp.endDate),
                    isCurrent: exp.isCurrent || false,
                    description: exp.description || null,
                    achievements: Array.isArray(exp.achievements) ? exp.achievements : (exp.achievements ? [String(exp.achievements)] : []),
                    skills: Array.isArray(exp.skills) ? exp.skills : (exp.skills ? [String(exp.skills)] : []),
                  })),
              }
            : undefined,

          // Create structured education records
          education: parsedCVData?.education?.length
            ? {
                create: parsedCVData.education
                  .filter((edu) => edu.institution)
                  .map((edu) => ({
                    institution: edu.institution,
                    degree: edu.degree || null,
                    field: edu.field || null,
                    startDate: parseDate(edu.startDate),
                    endDate: parseDate(edu.endDate),
                    grade: edu.grade || null,
                    achievements: Array.isArray(edu.achievements) ? edu.achievements : (edu.achievements ? [String(edu.achievements)] : []),
                  })),
              }
            : undefined,

          // Create certification records
          certifications: parsedCVData?.certifications?.length
            ? {
                create: parsedCVData.certifications
                  .filter((cert) => cert.name)
                  .map((cert) => ({
                    name: cert.name,
                    issuer: cert.issuer || null,
                    issueDate: parseDate(cert.issueDate),
                    expiryDate: parseDate(cert.expiryDate),
                    credentialId: cert.credentialId || null,
                    credentialUrl: cert.credentialUrl || null,
                  })),
              }
            : undefined,
        },
        include: {
          experience: true,
          education: true,
          certifications: true,
        },
      });

      // Create profile snapshot (point-in-time capture, same as portal apply)
      const profileSnapshot = {
        fullName: candidate.fullName,
        email: candidate.email,
        phone: candidate.phone,
        location: candidate.location,
        linkedinUrl: candidate.linkedinUrl,
        portfolioUrl: candidate.portfolioUrl,
        skills: candidate.skills,
        experienceYears: candidate.experienceYears,
        currentTitle: candidate.currentTitle,
        currentCompany: candidate.currentCompany,
        summary: candidate.summary,
        resumeUrl: cvDocument?.downloadUrl || null,
        resumeFileName: cv.name,
        experience: candidate.experience?.map((exp) => ({
          title: exp.title,
          company: exp.company,
          location: exp.location,
          startDate: exp.startDate?.toISOString(),
          endDate: exp.endDate?.toISOString(),
          isCurrent: exp.isCurrent,
          description: exp.description,
          achievements: exp.achievements,
          skills: exp.skills,
        })) || [],
        education: candidate.education?.map((edu) => ({
          institution: edu.institution,
          degree: edu.degree,
          field: edu.field,
          startDate: edu.startDate?.toISOString(),
          endDate: edu.endDate?.toISOString(),
          grade: edu.grade,
          achievements: edu.achievements,
        })) || [],
        certifications: candidate.certifications?.map((cert) => ({
          name: cert.name,
          issuer: cert.issuer,
          issueDate: cert.issueDate?.toISOString(),
          expiryDate: cert.expiryDate?.toISOString(),
          credentialId: cert.credentialId,
          credentialUrl: cert.credentialUrl,
        })) || [],
        snapshotAt: new Date().toISOString(),
      };

      application = await prisma.application.create({
        data: {
          candidateId: candidate.id,
          jobId,
          status: "NEW",
          resumeUrl: cvDocument?.downloadUrl || null,
          resumeFileName: cv.name,
          profileSnapshot: JSON.parse(JSON.stringify(profileSnapshot)),
          coverLetter: additionalNote || null,
          source: ApplicationSource.GUEST,
          sourceDetail: source || "Guest Application",
          appliedViaPortal: false,
          ...(cvDocument ? { documents: { connect: { id: cvDocument.id } } } : {}),
        },
      });

      // Update document with application and candidate reference
      if (cvDocument) {
        await prisma.document.update({
          where: { id: cvDocument.id },
          data: {
            applicationId: application.id,
            candidateId: candidate.id,
          },
        });
      }
    }

    // Create activity record for application submission
    const applicantName = existingCandidate?.fullName || fullName;
    await prisma.activity.create({
      data: {
        application: { connect: { id: application.id } },
        action: "APPLICATION_SUBMITTED",
        entityType: "APPLICATION",
        entityId: application.id,
        metadata: {
          source: ApplicationSource.GUEST,
          applicantName,
          applicantEmail: email,
          jobTitle: job.title,
          isGuestApplicant: false,
        },
      },
    });

    // Send notifications to dashboard users (recruiters, hiring managers)
    after(() =>
      getUsersToNotifyForJob(jobId)
        .then((userIds) =>
          notifyNewApplication({
            applicationId: application.id,
            candidateName: applicantName,
            jobTitle: job.title,
            jobId: jobId,
            notifyUserIds: userIds,
          })
        )
        .catch((err) => console.error("Failed to send dashboard notifications:", err))
    );

    // Auto-reply to the applicant. after() runs it once the response is sent,
    // so it never slows down or blocks the application.
    after(() =>
      sendApplicationReceivedEmail({
        email,
        name: applicantName,
        jobTitle: job.title,
        companyName: job.company.name,
        hasPortalAccount: false,
      }).catch((err) =>
        console.error("[Guest Apply] Auto-reply email failed:", err)
      )
    );

    return NextResponse.json(
      {
        success: true,
        data: {
          applicationId: application.id,
          jobTitle: job.title,
          companyName: job.company.name,
          isLinkedToCandidate: !!existingCandidate,
        },
        message: "Your application has been submitted successfully! We'll review it and get back to you.",
      },
      { headers: corsHeaders }
    );
  } catch (error) {
    console.error("Error submitting guest application:", error);
    return NextResponse.json(
      { success: false, error: "Failed to submit application. Please try again." },
      { status: 500, headers: corsHeaders }
    );
  }
}

/**
 * Simple email validation
 */
function isValidEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}
