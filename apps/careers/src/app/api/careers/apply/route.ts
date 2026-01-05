import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getSession, getCurrentAccount } from "@/lib/portal-auth";
import {
  createCandidateNotification,
  notifyNewApplication,
  getUsersToNotifyForJob,
} from "@/lib/notifications";
import { uploadApplicationFile, generateVisitorId } from "@/lib/onedrive";
import { queueAIMatchScore } from "@/lib/background-jobs";
import { NotificationType, ApplicationSource, DocumentType } from "@prisma/client";
import { parseCV, ParsedCVData } from "@/lib/cv-parser";
import { extractTextFromPDF } from "@/lib/pdf-parser";
import { extractTextFromDOCX } from "@/lib/docx-parser";

// Max file size: 10MB
const MAX_FILE_SIZE = 10 * 1024 * 1024;

// Allowed file types for CV
const ALLOWED_CV_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];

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
    const coverLetter = formData.get("coverLetter") as string | null;
    const expectedSalary = formData.get("expectedSalary") as string | null;
    const noticePeriod = formData.get("noticePeriod") as string | null;
    const source = formData.get("source") as string | null;
    const sourceDetail = formData.get("sourceDetail") as string | null;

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

    // Process CV if provided
    if (cv) {
      // Generate visitor ID for file storage
      const visitorId = generateVisitorId();

      // Get file buffer for upload and parsing
      const arrayBuffer = await cv.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);

      // Upload CV to OneDrive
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
      } catch (uploadError) {
        console.error("[Portal Apply] Failed to upload CV:", uploadError);
        return NextResponse.json(
          { success: false, error: "Failed to upload CV. Please try again." },
          { status: 500 }
        );
      }

      // Parse CV to extract structured data
      try {
        let cvText: string | null = null;

        // Extract text based on file type
        if (cv.type === "application/pdf") {
          cvText = await extractTextFromPDF(buffer);
        } else if (
          cv.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
          cv.type === "application/msword"
        ) {
          cvText = await extractTextFromDOCX(buffer);
        }

        // Parse the extracted text if we have enough content
        if (cvText && cvText.trim().length >= 50) {
          parsedCVData = await parseCV(cvText);
          console.log("[Portal Apply] CV parsed successfully:", {
            fileType: cv.type,
            location: parsedCVData.location,
            skills: parsedCVData.skills?.length || 0,
            experience: parsedCVData.experience?.length || 0,
            education: parsedCVData.education?.length || 0,
          });
        } else {
          console.log("[Portal Apply] CV text too short or empty to parse:", {
            fileType: cv.type,
            textLength: cvText?.trim().length || 0,
          });
        }
      } catch (parseError) {
        // CV parsing failure shouldn't block the application
        console.error("[Portal Apply] CV parsing failed (non-blocking):", parseError);
      }
    }

    // Use resume URL from attachment if no new CV uploaded
    if (!finalResumeUrl && candidate?.attachments?.[0]?.fileUrl) {
      finalResumeUrl = candidate.attachments[0].fileUrl;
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
          parsedData: parsedCVData ? {
            ...parsedCVData,
            parsedAt: new Date().toISOString(),
          } : undefined,

          // Resume file info
          resumeUrl: finalResumeUrl,
          resumeFileName: cv?.name || null,

          // Create structured experience records (like Recruiter Add)
          experience: parsedCVData?.experience?.length
            ? {
                create: parsedCVData.experience
                  .filter((exp) => exp.company) // company is required
                  .map((exp) => ({
                    title: exp.title,
                    company: exp.company,
                    location: exp.location || null,
                    startDate: parseDate(exp.startDate),
                    endDate: parseDate(exp.endDate),
                    isCurrent: exp.isCurrent || false,
                    description: exp.description || null,
                    achievements: exp.achievements || [],
                    skills: exp.skills || [],
                  })),
              }
            : undefined,

          // Create structured education records (like Recruiter Add)
          education: parsedCVData?.education?.length
            ? {
                create: parsedCVData.education.map((edu) => ({
                  institution: edu.institution,
                  degree: edu.degree || null,
                  field: edu.field || null,
                  startDate: parseDate(edu.startDate),
                  endDate: parseDate(edu.endDate),
                  grade: edu.grade || null,
                  achievements: edu.achievements || [],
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
        },
      });
    } else {
      // Update existing candidate with new parsed data if CV was uploaded
      if (parsedCVData) {
        // Delete existing experience and education records to replace with new ones
        await prisma.$transaction([
          prisma.candidateExperience.deleteMany({
            where: { candidateId: candidate.id },
          }),
          prisma.candidateEducation.deleteMany({
            where: { candidateId: candidate.id },
          }),
        ]);

        // Update candidate with all parsed fields
        candidate = await prisma.candidate.update({
          where: { id: candidate.id },
          data: {
            // Update with new parsed data
            location: parsedCVData.location || candidate.location,
            linkedinUrl: parsedCVData.linkedinUrl || candidate.linkedinUrl,
            portfolioUrl: parsedCVData.portfolioUrl || candidate.portfolioUrl,
            skills: parsedCVData.skills || candidate.skills,
            experienceYears: parsedCVData.experienceYears || candidate.experienceYears,
            currentTitle: parsedCVData.currentTitle || candidate.currentTitle,
            currentCompany: parsedCVData.currentCompany || candidate.currentCompany,
            summary: parsedCVData.summary || candidate.summary,
            parsedData: {
              ...parsedCVData,
              parsedAt: new Date().toISOString(),
            },

            // Update resume info
            resumeUrl: finalResumeUrl || candidate.resumeUrl,
            resumeFileName: cv?.name || candidate.resumeFileName,

            // Create new structured experience records
            experience: parsedCVData.experience?.length
              ? {
                  create: parsedCVData.experience
                    .filter((exp) => exp.company)
                    .map((exp) => ({
                      title: exp.title,
                      company: exp.company,
                      location: exp.location || null,
                      startDate: parseDate(exp.startDate),
                      endDate: parseDate(exp.endDate),
                      isCurrent: exp.isCurrent || false,
                      description: exp.description || null,
                      achievements: exp.achievements || [],
                      skills: exp.skills || [],
                    })),
                }
              : undefined,

            // Create new structured education records
            education: parsedCVData.education?.length
              ? {
                  create: parsedCVData.education.map((edu) => ({
                    institution: edu.institution,
                    degree: edu.degree || null,
                    field: edu.field || null,
                    startDate: parseDate(edu.startDate),
                    endDate: parseDate(edu.endDate),
                    grade: edu.grade || null,
                    achievements: edu.achievements || [],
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
      resumeFileName: cv?.name || candidate.resumeFileName,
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
      snapshotAt: new Date().toISOString(),
    };

    // Create application with proper portal fields and profile snapshot
    const application = await prisma.application.create({
      data: {
        candidateId: candidate.id,
        jobId,
        status: "NEW",
        resumeUrl: finalResumeUrl,
        resumeFileName: cv?.name || candidate.resumeFileName || null,
        profileSnapshot, // Point-in-time snapshot of profile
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
    getUsersToNotifyForJob(jobId)
      .then((userIds) => {
        notifyNewApplication({
          applicationId: application.id,
          candidateName: candidate.fullName,
          jobTitle: job.title,
          jobId: jobId,
          notifyUserIds: userIds,
        });
      })
      .catch((err) => console.error("Failed to send dashboard notifications:", err));

    // Queue AI match score calculation for background processing
    // The web app's cron job will process this from the shared BackgroundJob table
    queueAIMatchScore(application.id).catch((err) =>
      console.error("[Portal Apply] Failed to queue AI match:", err)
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
