import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import {
  notifyNewApplication,
  getUsersToNotifyForJob,
} from "@/lib/notifications";
import { uploadApplicationFile, generateVisitorId } from "@/lib/onedrive";
import { queueAIMatchScore } from "@/lib/background-jobs";
import { DocumentType, ApplicationSource } from "@prisma/client";
import { parseCV, ParsedCVData } from "@/lib/cv-parser";
import { extractTextFromPDF } from "@/lib/pdf-parser";
import { extractTextFromDOCX } from "@/lib/docx-parser";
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

/**
 * POST /api/careers/apply/guest - Submit anonymous/guest job application
 *
 * This endpoint allows anyone to apply for a job without creating an account.
 * Guest applicant data is stored in GuestApplicant table and visible only in
 * the specific job's pipeline (not in "All Candidates" list).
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

    // Check if this email has already applied for this job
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
    });

    // Generate visitor ID for file storage
    const visitorId = generateVisitorId();

    // Get file buffer for upload and parsing
    const arrayBuffer = await cv.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // Upload CV to OneDrive
    let cvDocument;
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
      console.error("Failed to upload CV:", uploadError);
      return NextResponse.json(
        { success: false, error: "Failed to upload CV. Please try again." },
        { status: 500, headers: corsHeaders }
      );
    }

    // Parse CV to extract structured data (location, skills, etc.)
    let parsedCVData: ParsedCVData | null = null;
    try {
      let cvText: string | null = null;

      // Extract text based on file type
      if (cv.type === "application/pdf") {
        cvText = await extractTextFromPDF(buffer);
      } else if (
        cv.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
        cv.type === "application/msword"
      ) {
        // Handle DOCX and DOC files
        cvText = await extractTextFromDOCX(buffer);
      }

      // Parse the extracted text if we have enough content
      if (cvText && cvText.trim().length >= 50) {
        parsedCVData = await parseCV(cvText);
        console.log("[Guest Apply] CV parsed successfully:", {
          fileType: cv.type,
          location: parsedCVData.location,
          skills: parsedCVData.skills?.length || 0,
          experience: parsedCVData.experience?.length || 0,
          education: parsedCVData.education?.length || 0,
        });
      } else {
        console.log("[Guest Apply] CV text too short or empty to parse:", {
          fileType: cv.type,
          textLength: cvText?.trim().length || 0,
        });
      }
    } catch (parseError) {
      // CV parsing failure shouldn't block the application
      console.error("[Guest Apply] CV parsing failed (non-blocking):", parseError);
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
      // Link to existing candidate - they have an account but are applying as guest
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
        resumeUrl: cvDocument.downloadUrl,
        resumeFileName: cv.name,
        snapshotAt: new Date().toISOString(),
      };

      application = await prisma.application.create({
        data: {
          candidateId: existingCandidate.id,
          jobId,
          status: "NEW",
          resumeUrl: cvDocument.downloadUrl,
          resumeFileName: cv.name,
          profileSnapshot, // Point-in-time snapshot
          coverLetter: additionalNote || null,
          source: ApplicationSource.GUEST,
          sourceDetail: source || "Guest Application (Matched to Candidate)",
          appliedViaPortal: false,
          documents: {
            connect: { id: cvDocument.id },
          },
        },
      });
    } else {
      // Create guest applicant and application with parsed CV data
      const guestApplicant = await prisma.guestApplicant.create({
        data: {
          fullName: fullName.trim(),
          email: email.toLowerCase(),
          companyId: job.companyId,
          additionalNote: additionalNote?.trim() || null,
          // Store parsed CV data
          location: parsedCVData?.location || null,
          phone: parsedCVData?.phone || null,
          linkedinUrl: parsedCVData?.linkedinUrl || null,
          portfolioUrl: parsedCVData?.portfolioUrl || null,
          cvEmail: parsedCVData?.email && parsedCVData.email.toLowerCase() !== email.toLowerCase()
            ? parsedCVData.email
            : null,
          parsedData: parsedCVData ? {
            ...parsedCVData,
            parsedAt: new Date().toISOString(),
          } : undefined,
          cvFileId: cvDocument.oneDriveId,
          cvFileName: cvDocument.fileName,
          cvFileUrl: cvDocument.downloadUrl,
        },
      });

      // Create profile snapshot for guest applicant
      const guestProfileSnapshot = {
        fullName: guestApplicant.fullName,
        email: guestApplicant.email,
        phone: guestApplicant.phone,
        location: guestApplicant.location,
        linkedinUrl: guestApplicant.linkedinUrl,
        portfolioUrl: guestApplicant.portfolioUrl,
        skills: parsedCVData?.skills || [],
        experienceYears: parsedCVData?.experienceYears || null,
        currentTitle: parsedCVData?.currentTitle || null,
        currentCompany: parsedCVData?.currentCompany || null,
        summary: parsedCVData?.summary || null,
        resumeUrl: cvDocument.downloadUrl,
        resumeFileName: cv.name,
        experience: parsedCVData?.experience || [],
        education: parsedCVData?.education || [],
        snapshotAt: new Date().toISOString(),
      };

      application = await prisma.application.create({
        data: {
          guestApplicantId: guestApplicant.id,
          jobId,
          status: "NEW",
          resumeUrl: cvDocument.downloadUrl,
          resumeFileName: cv.name,
          profileSnapshot: guestProfileSnapshot, // Point-in-time snapshot
          coverLetter: additionalNote || null,
          source: ApplicationSource.GUEST,
          sourceDetail: source || "Guest Application",
          appliedViaPortal: false,
          documents: {
            connect: { id: cvDocument.id },
          },
        },
      });

      // Update document with application reference
      await prisma.document.update({
        where: { id: cvDocument.id },
        data: { applicationId: application.id },
      });
    }

    // Create activity record for application submission
    await prisma.activity.create({
      data: {
        application: { connect: { id: application.id } },
        action: "APPLICATION_SUBMITTED",
        entityType: "APPLICATION",
        entityId: application.id,
        metadata: {
          source: ApplicationSource.GUEST,
          applicantName: existingCandidate?.fullName || fullName,
          applicantEmail: email,
          jobTitle: job.title,
          isGuestApplicant: !existingCandidate,
        },
      },
    });

    // Send notifications to dashboard users (recruiters, hiring managers)
    const applicantName = existingCandidate?.fullName || fullName;
    getUsersToNotifyForJob(jobId)
      .then((userIds) => {
        notifyNewApplication({
          applicationId: application.id,
          candidateName: applicantName,
          jobTitle: job.title,
          jobId: jobId,
          notifyUserIds: userIds,
        });
      })
      .catch((err) => console.error("Failed to send dashboard notifications:", err));

    // Queue AI match score calculation for background processing
    // The web app's cron job will process this from the shared BackgroundJob table
    queueAIMatchScore(application.id).catch((err) =>
      console.error("[Guest Apply] Failed to queue AI match:", err)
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
