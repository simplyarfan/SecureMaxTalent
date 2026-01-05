// AI Match Score calculation helper
import prisma from "@/lib/db";
import { calculateAIMatchScore, parseCV, ParsedCVData } from "@/lib/groq";
import { extractTextFromPDF } from "@/lib/pdf-parser";
import { downloadFile } from "@/lib/onedrive";

/**
 * Check if a candidate has sufficient profile data for AI match scoring
 * Returns true if the candidate has at least one of: skills, experience, or education
 */
export function hasSufficientProfileData(candidate: {
  skills?: string[] | null;
  experience?: unknown[];
  education?: unknown[];
  summary?: string | null;
  currentTitle?: string | null;
}): boolean {
  const hasSkills = Boolean(candidate.skills && candidate.skills.length > 0);
  const hasExperience = Boolean(candidate.experience && candidate.experience.length > 0);
  const hasEducation = Boolean(candidate.education && candidate.education.length > 0);
  const hasSummary = Boolean(candidate.summary && candidate.summary.trim().length > 0);
  const hasCurrentTitle = Boolean(candidate.currentTitle && candidate.currentTitle.trim().length > 0);

  // Must have at least skills OR experience OR education to run AI match
  return hasSkills || hasExperience || hasEducation || (hasSummary && hasCurrentTitle);
}

/**
 * Download and parse CV from a document record
 * Returns parsed CV data or null if parsing fails
 */
async function downloadAndParseCV(
  document: { oneDriveId: string; mimeType: string | null; downloadUrl: string | null }
): Promise<ParsedCVData | null> {
  try {
    // Only support PDF for now
    if (document.mimeType !== "application/pdf") {
      console.log(`[AI Match] Unsupported CV format: ${document.mimeType}`);
      return null;
    }

    // Download the file from OneDrive
    const buffer = await downloadFile(document.oneDriveId);

    // Extract text from PDF
    const cvText = await extractTextFromPDF(buffer);

    if (!cvText || cvText.trim().length < 50) {
      console.log("[AI Match] CV has insufficient text content");
      return null;
    }

    // Parse CV using AI
    const parsedData = await parseCV(cvText);
    return parsedData;
  } catch (error) {
    console.error("[AI Match] Failed to download/parse CV:", error);
    return null;
  }
}

/**
 * Calculate and save AI match score for an application
 * This function runs asynchronously and should be called with fire-and-forget pattern
 * to not block the main request/response cycle
 *
 * Supports both:
 * - Regular candidates (with profile data in Candidate table)
 * - Guest applicants (data parsed from CV document)
 *
 * @returns Object with success status and optional error message
 */
export async function calculateAndSaveAIMatchScore(applicationId: string): Promise<{ success: boolean; error?: string }> {
  try {
    console.log(`[AI Match] Starting calculation for application ${applicationId}`);

    // Get the application with candidate/guest applicant, job, and documents
    const application = await prisma.application.findUnique({
      where: { id: applicationId },
      include: {
        candidate: {
          include: {
            experience: true,
            education: true,
          },
        },
        guestApplicant: true,
        job: true,
        documents: {
          where: { documentType: "CV" },
          take: 1,
        },
      },
    });

    if (!application) {
      console.error(`[AI Match] Application ${applicationId} not found`);
      return { success: false, error: "Application not found" };
    }

    const { candidate, guestApplicant, job, documents } = application;
    const isGuestApplicant = !candidate && !!guestApplicant;

    let candidateData: ParsedCVData;

    if (candidate) {
      // Regular candidate with profile data
      // Check if candidate has sufficient profile data
      if (!hasSufficientProfileData(candidate)) {
        // Try to parse from CV document if available
        if (documents.length > 0) {
          console.log(`[AI Match] Candidate has insufficient profile data, trying CV parse for ${applicationId}`);
          const parsedCV = await downloadAndParseCV(documents[0]);
          if (parsedCV && hasSufficientProfileData(parsedCV)) {
            candidateData = parsedCV;
          } else {
            console.log(`[AI Match] Insufficient profile data for application ${applicationId}`);
            return {
              success: false,
              error: "Insufficient profile data. Candidate needs skills, experience, or education to calculate AI match."
            };
          }
        } else {
          console.log(`[AI Match] Insufficient profile data for application ${applicationId}`);
          return {
            success: false,
            error: "Insufficient profile data. Candidate needs skills, experience, or education to calculate AI match."
          };
        }
      } else {
        // Build parsed CV data from candidate profile
        candidateData = {
          fullName: candidate.fullName,
          email: candidate.email,
          phone: candidate.phone || undefined,
          location: candidate.location || undefined,
          linkedinUrl: candidate.linkedinUrl || undefined,
          portfolioUrl: candidate.portfolioUrl || undefined,
          summary: candidate.summary || undefined,
          currentTitle: candidate.currentTitle || undefined,
          currentCompany: candidate.currentCompany || undefined,
          experienceYears: candidate.experienceYears || undefined,
          skills: candidate.skills || [],
          experience: candidate.experience.map((exp) => ({
            title: exp.title,
            company: exp.company,
            location: exp.location || undefined,
            startDate: exp.startDate?.toISOString().slice(0, 7),
            endDate: exp.endDate?.toISOString().slice(0, 7),
            isCurrent: exp.isCurrent,
            description: exp.description || undefined,
            achievements: exp.achievements || [],
            skills: exp.skills || [],
          })),
          education: candidate.education.map((edu) => ({
            institution: edu.institution,
            degree: edu.degree || undefined,
            field: edu.field || undefined,
            startDate: edu.startDate?.toISOString().slice(0, 7),
            endDate: edu.endDate?.toISOString().slice(0, 7),
            grade: edu.grade || undefined,
            achievements: edu.achievements || [],
          })),
        };
      }
    } else if (isGuestApplicant) {
      // Guest applicant - check if we already have parsed data from the careers app
      const existingParsedData = guestApplicant.parsedData as ParsedCVData | null;

      if (existingParsedData && hasSufficientProfileData(existingParsedData)) {
        // Use the already parsed data from the careers app
        console.log(`[AI Match] Using existing parsed data for guest applicant ${applicationId}`);
        candidateData = {
          ...existingParsedData,
          fullName: guestApplicant.fullName || existingParsedData.fullName,
          email: guestApplicant.email || existingParsedData.email,
          phone: guestApplicant.phone || existingParsedData.phone,
          linkedinUrl: guestApplicant.linkedinUrl || existingParsedData.linkedinUrl,
          portfolioUrl: guestApplicant.portfolioUrl || existingParsedData.portfolioUrl,
        };
      } else {
        // Fallback: try to parse CV document
        if (documents.length === 0) {
          console.log(`[AI Match] Guest applicant has no CV document for application ${applicationId}`);
          return {
            success: false,
            error: "Guest applicant has no CV document to analyze."
          };
        }

        console.log(`[AI Match] Parsing CV for guest applicant ${applicationId}`);
        const parsedCV = await downloadAndParseCV(documents[0]);

        if (!parsedCV) {
          console.log(`[AI Match] Failed to parse CV for guest applicant ${applicationId}`);
          return {
            success: false,
            error: "Failed to parse CV document."
          };
        }

        if (!hasSufficientProfileData(parsedCV)) {
          console.log(`[AI Match] Parsed CV has insufficient data for ${applicationId}`);
          return {
            success: false,
            error: "CV does not contain enough information (skills, experience, or education) for AI matching."
          };
        }

        // Use guest applicant's name and email, but rest from parsed CV
        candidateData = {
          ...parsedCV,
          fullName: guestApplicant.fullName || parsedCV.fullName,
          email: guestApplicant.email || parsedCV.email,
          phone: guestApplicant.phone || parsedCV.phone,
          linkedinUrl: guestApplicant.linkedinUrl || parsedCV.linkedinUrl,
          portfolioUrl: guestApplicant.portfolioUrl || parsedCV.portfolioUrl,
        };
      }
    } else {
      console.error(`[AI Match] Application ${applicationId} has no candidate or guest applicant`);
      return { success: false, error: "Application has no associated candidate or guest applicant" };
    }

    // Extract education requirement from requirements if present
    const educationKeywords = ["Bachelor", "Master", "PhD", "Degree", "Diploma", "Associate", "BSc", "MSc", "MBA"];
    const educationRequirement = job.requirements?.find((req) =>
      educationKeywords.some((kw) => req.toLowerCase().includes(kw.toLowerCase()))
    ) || "Not specified";

    // Calculate AI match score with all available job skills
    const matchScoreData = await calculateAIMatchScore(candidateData, {
      title: job.title,
      description: job.description,
      requirements: job.requirements || [],
      requiredSkills: job.requiredSkills || [],
      preferredSkills: job.preferredSkills || [],
      educationRequirement,
      department: job.department || undefined,
    });

    // Upsert the match score
    await prisma.aIMatchScore.upsert({
      where: { applicationId },
      update: {
        overallScore: matchScoreData.overallScore,
        overallLabel: matchScoreData.overallLabel,
        skillsScore: matchScoreData.skillsScore,
        skillsLabel: matchScoreData.skillsLabel,
        experienceScore: matchScoreData.experienceScore,
        experienceLabel: matchScoreData.experienceLabel,
        educationScore: matchScoreData.educationScore,
        educationLabel: matchScoreData.educationLabel,
        narrative: matchScoreData.narrative,
        technicalSkills: matchScoreData.technicalSkills,
        technicalSkillsCount: matchScoreData.technicalSkillsCount,
        technicalSkillsTotal: matchScoreData.technicalSkillsTotal,
        transferableSkills: matchScoreData.transferableSkills,
        transferableCount: matchScoreData.transferableCount,
        transferableTotal: matchScoreData.transferableTotal,
        educationDetails: matchScoreData.educationDetails,
        updatedAt: new Date(),
      },
      create: {
        applicationId,
        overallScore: matchScoreData.overallScore,
        overallLabel: matchScoreData.overallLabel,
        skillsScore: matchScoreData.skillsScore,
        skillsLabel: matchScoreData.skillsLabel,
        experienceScore: matchScoreData.experienceScore,
        experienceLabel: matchScoreData.experienceLabel,
        educationScore: matchScoreData.educationScore,
        educationLabel: matchScoreData.educationLabel,
        narrative: matchScoreData.narrative,
        technicalSkills: matchScoreData.technicalSkills,
        technicalSkillsCount: matchScoreData.technicalSkillsCount,
        technicalSkillsTotal: matchScoreData.technicalSkillsTotal,
        transferableSkills: matchScoreData.transferableSkills,
        transferableCount: matchScoreData.transferableCount,
        transferableTotal: matchScoreData.transferableTotal,
        educationDetails: matchScoreData.educationDetails,
      },
    });

    // Update the application's matchScore field
    await prisma.application.update({
      where: { id: applicationId },
      data: { matchScore: matchScoreData.overallScore },
    });

    console.log(`[AI Match] Successfully calculated score for application ${applicationId}: ${matchScoreData.overallScore}%`);
    return { success: true };
  } catch (error) {
    console.error(`[AI Match] Error calculating score for application ${applicationId}:`, error);
    return { success: false, error: "Failed to calculate AI match score. Please try again." };
  }
}
