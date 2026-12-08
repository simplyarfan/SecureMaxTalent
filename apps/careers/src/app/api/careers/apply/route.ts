import { NextResponse, after } from "next/server";
import prisma from "@/lib/db";
import { getSession, getCurrentAccount } from "@/lib/portal-auth";
import {
  createCandidateNotification,
  notifyNewApplication,
  getUsersToNotifyForJob,
} from "@/lib/notifications";
import { uploadApplicationFile, generateVisitorId } from "@/lib/onedrive";
import { sendApplicationReceivedEmail } from "@/lib/smtp-email";
import { NotificationType, ApplicationSource, DocumentType } from "@prisma/client";
import {
  parseCVFromBuffer,
  validateCVContent,
  extractTextFromPDF,
  extractTextFromDOCX,
} from "@apex-talent/utils/parsers";
import type { ParsedCVData } from "@apex-talent/utils/parsers";

// Max file size: 10MB
const MAX_FILE_SIZE = 10 * 1024 * 1024;

// Allowed file types for CV
const ALLOWED_CV_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];

// Allowed file types for attachments (more permissive)
const ALLOWED_ATTACHMENT_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "image/jpeg",
  "image/png",
  "image/gif",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
];

const MAX_ATTACHMENTS = 4;

// Helper function to parse date strings (same as Recruiter Add flow)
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
 * POST /api/careers/apply - Submit job application (requires authentication)
 *
 * This endpoint now matches the Recruiter Add flow:
 * - Accepts FormData with CV file upload
 * - Parses CV server-side to extract structured data
 * - Creates Candidate with ALL fields (skills, experience, education, etc.)
 * - Creates structured CandidateExperience and CandidateEducation records
 *
 * Body (FormData):
 * - jobId: string (required)
 * - cv: File (optional but recommended - PDF, DOC, or DOCX)
 * - coverLetter: string (optional)
 * - expectedSalary: string (optional)
 * - noticePeriod: string (optional)
 * - source: string (optional)
 * - sourceDetail: string (optional)
 */
export async function POST(request: Request) {
  try {
    // Require authentication
    const session = await getSession();
    if (!session) {
      return NextResponse.json(
        { success: false, error: "Please sign in to apply for jobs" },
        { status: 401 }
      );
    }

    const account = await getCurrentAccount();
    if (!account) {
      return NextResponse.json(
        { success: false, error: "Account not found" },
        { status: 401 }
      );
    }

    // Parse form data
    const formData = await request.formData();
    const jobId = formData.get("jobId") as string | null;
    const cv = formData.get("cv") as File | null;
    const cvSource = formData.get("cvSource") as "profile" | "custom" | null;
    const coverLetter = formData.get("coverLetter") as string | null;
    const expectedSalary = formData.get("expectedSalary") as string | null;
    const noticePeriod = formData.get("noticePeriod") as string | null;
    const source = formData.get("source") as string | null;
    const sourceDetail = formData.get("sourceDetail") as string | null;
    const providedParsedData = formData.get("parsedData") as string | null;

    // Get all attachments (multiple files with same key)
    const attachmentFiles: File[] = [];
    const attachmentEntries = formData.getAll("attachments");
    for (const entry of attachmentEntries) {
      if (entry instanceof File && entry.size > 0) {
        attachmentFiles.push(entry);
      }
    }

    // Validate required fields
    if (!jobId) {
      return NextResponse.json(
        { success: false, error: "Job ID is required" },
        { status: 400 }
      );
    }

    // Validate CV file if provided
    if (cv) {
      if (cv.size > MAX_FILE_SIZE) {
        return NextResponse.json(
          { success: false, error: "CV file size exceeds 10MB limit" },
          { status: 400 }
        );
      }

      if (!ALLOWED_CV_TYPES.includes(cv.type)) {
        return NextResponse.json(
          { success: false, error: "CV must be a PDF, DOC, or DOCX file" },
          { status: 400 }
        );
      }
    }

    // Validate attachments
    if (attachmentFiles.length > MAX_ATTACHMENTS) {
      return NextResponse.json(
        { success: false, error: `Maximum ${MAX_ATTACHMENTS} attachments allowed` },
        { status: 400 }
      );
    }

    for (const file of attachmentFiles) {
      if (file.size > MAX_FILE_SIZE) {
        return NextResponse.json(
          { success: false, error: `Attachment "${file.name}" exceeds 10MB limit` },
          { status: 400 }
        );
      }
      if (!ALLOWED_ATTACHMENT_TYPES.includes(file.type)) {
        return NextResponse.json(
          { success: false, error: `Attachment "${file.name}" is not a supported file type` },
          { status: 400 }
        );
      }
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
        { status: 404 }
      );
    }

    if (job.status !== "ACTIVE") {
      return NextResponse.json(
        { success: false, error: "This job is no longer accepting applications" },
        { status: 400 }
      );
    }

    // Find existing candidate profile for this company
    let candidate = await prisma.candidate.findFirst({
      where: {
        accountId: session.accountId,
        companyId: job.companyId,
      },
      include: {
        applications: {
          where: { jobId },
        },
        attachments: {
          where: { fileType: "resume" },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
        experience: true,
        education: true,
        certifications: true,
      },
    });

    // Check if already applied
    if (candidate && candidate.applications.length > 0) {
      return NextResponse.json(
        { success: false, error: "You have already applied for this position" },
        { status: 409 }
      );
    }

    // Initialize variables for CV processing
    let cvDocument = null;
    let parsedCVData: ParsedCVData | null = null;
    let finalResumeUrl: string | null = null;
    let finalResumeFileName: string | null = null;

    // Determine CV source
    const useProfileCV = cvSource === 'profile' || (!cv && cvSource !== 'custom');

    // If using profile CV, get it from existing candidate or account profile
    if (useProfileCV) {
      // Use existing profile resume if available
      if (candidate?.resumeUrl) {
        finalResumeUrl = candidate.resumeUrl;
        finalResumeFileName = candidate.resumeFileName || null;
        console.log("[Portal Apply] Using existing profile CV:", finalResumeFileName);
      } else if (candidate?.attachments?.[0]?.fileUrl) {
        finalResumeUrl = candidate.attachments[0].fileUrl;
        finalResumeFileName = candidate.attachments[0].fileName;
        console.log("[Portal Apply] Using profile attachment as CV:", finalResumeFileName);
      }
    }

    // Process custom CV if provided
    if (cv && cvSource === 'custom') {
      // Generate visitor ID for file storage
      const visitorId = generateVisitorId();

      // Get file buffer for upload and parsing
      const arrayBuffer = await cv.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);

      // STEP 1: Extract CV text using the shared parser pipeline.
      let cvText: string | null = null;

      if (cv.type === "application/pdf") {
        try {
          cvText = await extractTextFromPDF(buffer, { maxLength: 80_000 });
        } catch (extractError) {
          console.error("[Portal Apply] Failed to extract text from PDF:", extractError);
          return NextResponse.json(
            { success: false, error: "Could not read the PDF. Please try a different file." },
            { status: 400 }
          );
        }
      } else if (
        cv.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
        cv.type === "application/msword"
      ) {
        try {
          cvText = await extractTextFromDOCX(buffer, { maxLength: 80_000 });
        } catch (extractError) {
          console.error("[Portal Apply] Failed to extract text from CV:", extractError);
          return NextResponse.json(
            { success: false, error: "Could not read the document. Please try a different file." },
            { status: 400 }
          );
        }
      }

      // STEP 2: Fast CV validation (regex-based, no AI)
      if (!cvText || cvText.trim().length < 50) {
        return NextResponse.json(
          { success: false, error: "Could not extract enough text from the CV. Please upload a clearer document." },
          { status: 400 }
        );
      }

      const validation = validateCVContent(cvText);
      if (!validation.isValid) {
        const typeLabels: Record<string, string> = {
          invoice: "an invoice or billing document",
          cover_letter: "a cover letter",
          letter: "a letter of recommendation",
          other: "not a CV/resume",
        };
        const detectedLabel = typeLabels[validation.detectedType] || "not a CV/resume";

        return NextResponse.json(
          {
            success: false,
            error: validation.message || `This document appears to be ${detectedLabel}. Please upload your CV/resume containing your work experience, education, and contact information.`,
            code: "INVALID_CV",
            detectedType: validation.detectedType,
          },
          { status: 400 }
        );
      }

      // STEP 3: Upload CV to OneDrive (only if validation passed)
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

        finalResumeUrl = uploadResult.downloadUrl;
        finalResumeFileName = cv.name;
      } catch (uploadError) {
        console.error("[Portal Apply] Failed to upload CV:", uploadError);
        return NextResponse.json(
          { success: false, error: "Failed to upload CV. Please try again." },
          { status: 500 }
        );
      }

      // STEP 4: Use provided parsed data (user-reviewed) OR parse CV
      try {
        // Check if user-reviewed parsed data was provided
        if (providedParsedData) {
          try {
            parsedCVData = JSON.parse(providedParsedData) as ParsedCVData;
            console.log("[Portal Apply] Using user-reviewed parsed data:", {
              fullName: parsedCVData.fullName,
              skills: parsedCVData.skills?.length || 0,
              experience: parsedCVData.experience?.length || 0,
              education: parsedCVData.education?.length || 0,
            });
          } catch (jsonError) {
            console.error("[Portal Apply] Failed to parse provided data, falling back to extraction:", jsonError);
            // Fall through to parse CV
          }
        }

        // If no provided data or parsing failed, parse the CV from buffer
        if (!parsedCVData) {
          parsedCVData = await parseCVFromBuffer(buffer, cv.name);
        }
      } catch (parseError) {
        // CV parsing failure shouldn't block the application
        console.error("[Portal Apply] CV parsing failed (non-blocking):", parseError);
      }
    }

    // Create or update candidate with parsed CV data (matching Recruiter Add flow)
    if (!candidate) {
      // Create new candidate with full parsed data
      candidate = await prisma.candidate.create({
        data: {
          // Basic info from account
          fullName: parsedCVData?.fullName || account.fullName,
          email: parsedCVData?.email || account.email,
          phone: parsedCVData?.phone || account.phone || null,
          companyId: job.companyId,
          accountId: session.accountId,
          source: source || "Direct",

          // Parsed CV data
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
          resumeUrl: finalResumeUrl,
          resumeFileName: finalResumeFileName,

          // Create structured experience records (like Recruiter Add)
          experience: parsedCVData?.experience?.length
            ? {
                create: parsedCVData.experience
                  .filter((exp) => exp.company && exp.title) // Both required
                  .map((exp) => ({
                    title: exp.title,
                    company: exp.company,
                    location: exp.location || null,
                    startDate: parseDate(exp.startDate),
                    endDate: parseDate(exp.endDate),
                    isCurrent: exp.isCurrent || false,
                    description: exp.description || null,
                    // Ensure achievements and skills are always arrays (CV parser may return string)
                    achievements: Array.isArray(exp.achievements) ? exp.achievements : (exp.achievements ? [String(exp.achievements)] : []),
                    skills: Array.isArray(exp.skills) ? exp.skills : (exp.skills ? [String(exp.skills)] : []),
                  })),
              }
            : undefined,

          // Create structured education records (like Recruiter Add)
          education: parsedCVData?.education?.length
            ? {
                create: parsedCVData.education
                  .filter((edu) => edu.institution) // Institution is required
                  .map((edu) => ({
                    institution: edu.institution,
                    degree: edu.degree || null,
                    field: edu.field || null,
                    startDate: parseDate(edu.startDate),
                    endDate: parseDate(edu.endDate),
                    grade: edu.grade || null,
                    // Ensure achievements is always an array (CV parser may return string)
                    achievements: Array.isArray(edu.achievements) ? edu.achievements : (edu.achievements ? [String(edu.achievements)] : []),
                  })),
              }
            : undefined,

          // Create certification records
          certifications: parsedCVData?.certifications?.length
            ? {
                create: parsedCVData.certifications
                  .filter((cert) => cert.name) // Name is required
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
          applications: {
            where: { jobId },
          },
          attachments: {
            where: { fileType: "resume" },
            orderBy: { createdAt: "desc" },
            take: 1,
          },
          experience: true,
          education: true,
          certifications: true,
        },
      });
    } else {
      // Update existing candidate with parsed CV data if custom CV was uploaded
      // IMPORTANT: For tailored CVs, we only update: skills, experience, education, certifications
      // We do NOT update contact info, URLs, or other profile fields to preserve candidate's profile
      if (parsedCVData) {
        // Delete existing experience, education, and certifications to replace with new ones
        await prisma.$transaction([
          prisma.candidateExperience.deleteMany({
            where: { candidateId: candidate.id },
          }),
          prisma.candidateEducation.deleteMany({
            where: { candidateId: candidate.id },
          }),
          prisma.candidateCertification.deleteMany({
            where: { candidateId: candidate.id },
          }),
        ]);

        // Update candidate with ONLY core fields from tailored CV
        candidate = await prisma.candidate.update({
          where: { id: candidate.id },
          data: {
            // Only update skills from tailored CV (merge or replace based on preference)
            skills: parsedCVData.skills?.length ? parsedCVData.skills : candidate.skills,

            // Update resume info for this application
            resumeUrl: finalResumeUrl || candidate.resumeUrl,
            resumeFileName: finalResumeFileName || candidate.resumeFileName,

            // Store parsed data for reference
            parsedData: JSON.parse(JSON.stringify({
              ...parsedCVData,
              parsedAt: new Date().toISOString(),
              parsedFromTailoredCV: true,
            })),

            // Create new structured experience records
            experience: parsedCVData.experience?.length
              ? {
                  create: parsedCVData.experience
                    .filter((exp) => exp.company && exp.title) // Both required
                    .map((exp) => ({
                      title: exp.title,
                      company: exp.company,
                      location: exp.location || null,
                      startDate: parseDate(exp.startDate),
                      endDate: parseDate(exp.endDate),
                      isCurrent: exp.isCurrent || false,
                      description: exp.description || null,
                      // Ensure achievements and skills are always arrays (CV parser may return string)
                      achievements: Array.isArray(exp.achievements) ? exp.achievements : (exp.achievements ? [String(exp.achievements)] : []),
                      skills: Array.isArray(exp.skills) ? exp.skills : (exp.skills ? [String(exp.skills)] : []),
                    })),
                }
              : undefined,

            // Create new structured education records
            education: parsedCVData.education?.length
              ? {
                  create: parsedCVData.education
                    .filter((edu) => edu.institution) // Institution is required
                    .map((edu) => ({
                      institution: edu.institution,
                      degree: edu.degree || null,
                      field: edu.field || null,
                      startDate: parseDate(edu.startDate),
                      endDate: parseDate(edu.endDate),
                      grade: edu.grade || null,
                      // Ensure achievements is always an array (CV parser may return string)
                      achievements: Array.isArray(edu.achievements) ? edu.achievements : (edu.achievements ? [String(edu.achievements)] : []),
                    })),
                }
              : undefined,

            // Create new certification records
            certifications: parsedCVData.certifications?.length
              ? {
                  create: parsedCVData.certifications
                    .filter((cert) => cert.name) // Name is required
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
            applications: {
              where: { jobId },
            },
            attachments: {
              where: { fileType: "resume" },
              orderBy: { createdAt: "desc" },
              take: 1,
            },
            experience: true,
            education: true,
            certifications: true,
          },
        });
      }
    }

    // Ensure candidate is not null (TypeScript safety)
    if (!candidate) {
      return NextResponse.json(
        { success: false, error: "Failed to create or update candidate profile" },
        { status: 500 }
      );
    }

    // Create profile snapshot (point-in-time capture of candidate's profile at application time)
    // This ensures future profile edits don't affect this application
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
      resumeUrl: finalResumeUrl || candidate.resumeUrl,
      resumeFileName: finalResumeFileName || candidate.resumeFileName,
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

    // Create application with proper portal fields and profile snapshot
    const application = await prisma.application.create({
      data: {
        candidateId: candidate.id,
        jobId,
        status: "NEW",
        resumeUrl: finalResumeUrl,
        resumeFileName: finalResumeFileName || candidate.resumeFileName || null,
        profileSnapshot: JSON.parse(JSON.stringify(profileSnapshot)), // Point-in-time snapshot of profile (serialized for Prisma JSON field)
        coverLetter: coverLetter || null,
        source: ApplicationSource.DIRECT,
        sourceDetail: sourceDetail || "Portal Application",
        expectedSalary: expectedSalary || null,
        noticePeriod: noticePeriod || null,
        appliedViaPortal: true,
        // Connect document if uploaded
        ...(cvDocument && {
          documents: {
            connect: { id: cvDocument.id },
          },
        }),
      },
    });

    // Update document with application reference if uploaded
    if (cvDocument) {
      await prisma.document.update({
        where: { id: cvDocument.id },
        data: {
          applicationId: application.id,
          candidateId: candidate.id,
        },
      });
    }

    // Upload and create ApplicationAttachment records for additional attachments
    const uploadedAttachments: { fileName: string; displayName: string }[] = [];
    if (attachmentFiles.length > 0) {
      const visitorId = generateVisitorId();

      for (const file of attachmentFiles) {
        try {
          const arrayBuffer = await file.arrayBuffer();
          const buffer = Buffer.from(arrayBuffer);

          // Upload to OneDrive
          const uploadResult = await uploadApplicationFile(
            buffer,
            file.name,
            jobId,
            visitorId,
            "attachment",
            file.type
          );

          // Create ApplicationAttachment record
          await prisma.applicationAttachment.create({
            data: {
              applicationId: application.id,
              displayName: file.name.replace(/\.[^/.]+$/, ""), // Remove extension for display
              fileName: uploadResult.fileName,
              fileType: file.type,
              fileSize: file.size,
              fileUrl: uploadResult.downloadUrl,
              storagePath: uploadResult.folderPath,
            },
          });

          uploadedAttachments.push({
            fileName: uploadResult.fileName,
            displayName: file.name,
          });

          console.log(`[Portal Apply] Attachment uploaded: ${file.name}`);
        } catch (attachError) {
          // Log but don't fail the whole application for attachment failures
          console.error(`[Portal Apply] Failed to upload attachment ${file.name}:`, attachError);
        }
      }

      if (uploadedAttachments.length > 0) {
        console.log(`[Portal Apply] Successfully uploaded ${uploadedAttachments.length} attachment(s)`);
      }
    }

    // Create activity record for application submission (matches Guest Apply flow)
    await prisma.activity.create({
      data: {
        application: { connect: { id: application.id } },
        action: "APPLICATION_SUBMITTED",
        entityType: "APPLICATION",
        entityId: application.id,
        metadata: {
          source: ApplicationSource.DIRECT,
          applicantName: candidate.fullName,
          applicantEmail: candidate.email,
          jobTitle: job.title,
          isGuestApplicant: false,
          appliedViaPortal: true,
          cvParsed: !!parsedCVData,
          skillsExtracted: parsedCVData?.skills?.length || 0,
          experienceExtracted: parsedCVData?.experience?.length || 0,
          educationExtracted: parsedCVData?.education?.length || 0,
        },
      },
    });

    // Send confirmation notification to candidate
    createCandidateNotification({
      candidateAccountId: session.accountId,
      type: NotificationType.APPLICATION_SUBMITTED,
      title: "Application Submitted",
      message: `Your application for ${job.title} at ${job.company.name} has been received. We'll notify you of any updates.`,
      actionUrl: `/portal`,
    }).catch((err) => console.error("Failed to send notification:", err));

    // Send notifications to dashboard users (recruiters, hiring managers)
    after(() =>
      getUsersToNotifyForJob(jobId)
        .then((userIds) =>
          notifyNewApplication({
            applicationId: application.id,
            candidateName: candidate.fullName,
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
        email: candidate.email,
        name: candidate.fullName,
        jobTitle: job.title,
        companyName: job.company.name,
        hasPortalAccount: true,
      }).catch((err) =>
        console.error("[Portal Apply] Auto-reply email failed:", err)
      )
    );

    return NextResponse.json({
      success: true,
      data: {
        applicationId: application.id,
        candidateId: candidate.id,
        jobTitle: job.title,
        companyName: job.company.name,
        cvParsed: !!parsedCVData,
        experienceCount: candidate.experience?.length || 0,
        educationCount: candidate.education?.length || 0,
        skillsCount: candidate.skills?.length || 0,
      },
      message: "Application submitted successfully!",
    });
  } catch (error) {
    console.error("Error submitting application:", error);
    return NextResponse.json(
      { success: false, error: "Failed to submit application" },
      { status: 500 }
    );
  }
}
