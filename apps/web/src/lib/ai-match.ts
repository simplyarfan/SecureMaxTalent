// AI Match Score calculation helper
import prisma from "@/lib/db";
import { Prisma } from "@prisma/client";
import { runLLMInference, parseCV } from "@/lib/ai-service";
import type { AIMatchScoreData } from "@/lib/ai-service";
import type { ParsedCVData } from "@/lib/cv-types";
import { extractTextFromPDF } from "@/lib/pdf-parser";
import { downloadFile } from "@/lib/onedrive";
import {
  matchSkillsDeterministic,
  compareEducation,
  scoreExperienceYears,
  scoreCertifications,
  scoreProjects,
} from "@/lib/ai-match-deterministic";
import { calculateCompositeScore, scoreToLabel } from "@/lib/ai-match-scorer";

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
      return null;
    }

    // Download the file from OneDrive
    const buffer = await downloadFile(document.oneDriveId);

    // Extract text from PDF
    const cvText = await extractTextFromPDF(buffer);

    if (!cvText || cvText.trim().length < 50) {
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
    // Get the application with candidate/guest applicant, job, and documents
    const application = await prisma.application.findUnique({
      where: { id: applicationId },
      include: {
        candidate: {
          include: {
            experience: true,
            education: true,
            certifications: true,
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
          const parsedCV = await downloadAndParseCV(documents[0]);
          if (parsedCV && hasSufficientProfileData(parsedCV)) {
            candidateData = parsedCV;
          } else {
            return {
              success: false,
              error: "Insufficient profile data. Candidate needs skills, experience, or education to calculate AI match."
            };
          }
        } else {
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
          certifications: (candidate.certifications || []).map((cert) => ({
            name: cert.name,
            issuer: cert.issuer || undefined,
            issueDate: cert.issueDate?.toISOString().slice(0, 7),
            expiryDate: cert.expiryDate?.toISOString().slice(0, 7),
            credentialId: cert.credentialId || undefined,
            credentialUrl: cert.credentialUrl || undefined,
          })),
        };
      }
    } else if (isGuestApplicant) {
      // Guest applicant - check if we already have parsed data from the careers app
      const existingParsedData = guestApplicant.parsedData as ParsedCVData | null;

      if (existingParsedData && hasSufficientProfileData(existingParsedData)) {
        // Use the already parsed data from the careers app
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
          return {
            success: false,
            error: "Guest applicant has no CV document to analyze."
          };
        }

        const parsedCV = await downloadAndParseCV(documents[0]);

        if (!parsedCV) {
          return {
            success: false,
            error: "Failed to parse CV document."
          };
        }

        if (!hasSufficientProfileData(parsedCV)) {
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

    // ================================================================
    // STEP 1: Deterministic Matching
    // ================================================================
    const jobRequiredSkills = job.requiredSkills || [];
    const jobPreferredSkills = job.preferredSkills || [];
    const jobRequirements = job.requirements || [];

    // 1A. Skill keyword matching
    const skillsMatch = matchSkillsDeterministic(
      candidateData.skills,
      jobRequiredSkills,
      jobPreferredSkills
    );

    // 1B. Education level comparison
    const educationKeywords = ["Bachelor", "Master", "PhD", "Degree", "Diploma", "Associate", "BSc", "MSc", "MBA"];
    const educationRequirement = jobRequirements.find((req) =>
      educationKeywords.some((kw) => req.toLowerCase().includes(kw.toLowerCase()))
    ) || "Not specified";
    const candidateDegree = candidateData.education?.[0]?.degree;
    const educationResult = compareEducation(candidateDegree, educationRequirement);

    // 1C. Experience years check
    const experienceYearsResult = scoreExperienceYears(
      candidateData.experienceYears,
      jobRequirements
    );

    // 1D. Certification relevance
    const certResult = scoreCertifications(
      (candidateData.certifications || []).map((c) => ({ name: c.name, issuer: c.issuer })),
      job.description,
      jobRequirements
    );

    // 1E. Project relevance
    const projectResult = scoreProjects(
      candidateData.projects || [],
      jobRequiredSkills,
      job.description,
      job.title
    );

    // ================================================================
    // STEP 2: LLM Inference (only what deterministic can't do)
    // ================================================================
    const llmResult = await runLLMInference({
      candidateData,
      jobTitle: job.title,
      jobDescription: job.description,
      jobRequirements,
      jobDepartment: job.department || undefined,
      unmatchedRequiredSkills: skillsMatch.unmatchedRequired,
      unmatchedPreferredSkills: skillsMatch.unmatchedPreferred,
    });

    // ================================================================
    // STEP 3: Merge results + Composite Score
    // ================================================================

    // Count LLM-inferred skill matches
    const llmInferredMatchCount = llmResult.inferredSkills.filter((s) => s.hasSkill).length;

    // Blend deterministic project score with LLM project relevance
    const blendedProjectScore = projectResult.totalProjects > 0
      ? Math.round(projectResult.score * 0.5 + llmResult.projectRelevance * 0.5)
      : llmResult.projectRelevance > 0 ? llmResult.projectRelevance : 0;

    const compositeInput = {
      deterministicSkillMatchRate: skillsMatch.requiredMatchRate,
      preferredSkillMatchRate: skillsMatch.preferredMatchRate,
      educationScore: educationResult.score,
      experienceYearsScore: experienceYearsResult.score,
      certificationsScore: certResult.score,
      projectsScore: blendedProjectScore,
      llmInferredMatchCount,
      totalRequiredSkills: jobRequiredSkills.length,
      llmExperienceRelevance: llmResult.experienceRelevance,
    };

    const composite = calculateCompositeScore(compositeInput);

    // ================================================================
    // STEP 4: Build unified technical skills array for display
    // ================================================================
    const technicalSkills: AIMatchScoreData["technicalSkills"] = [];

    // Add deterministic matches first
    for (const match of skillsMatch.requiredMatches) {
      if (match.matched) {
        const matchLabel = match.matchType === "exact"
          ? "Exact match"
          : match.matchType === "synonym"
            ? "Synonym match"
            : "Contains match";
        technicalSkills.push({
          skill: match.skill,
          candidateHas: true,
          verifiedBy: matchLabel,
          matchConfidence: "High",
        });
      }
    }

    // Add LLM-inferred skills
    for (const inferred of llmResult.inferredSkills) {
      technicalSkills.push({
        skill: inferred.skill,
        candidateHas: inferred.hasSkill,
        verifiedBy: inferred.hasSkill ? "+ Inferred" : "—",
        matchConfidence: inferred.confidence,
      });
    }

    const technicalSkillsCount = technicalSkills.filter((s) => s.candidateHas).length;
    const technicalSkillsTotal = jobRequiredSkills.length || technicalSkills.length;

    // Build transferable skills from LLM
    const transferableSkills: AIMatchScoreData["transferableSkills"] = llmResult.transferableSkills.map((ts) => ({
      skill: ts.skill,
      candidateHas: ts.demonstrated,
      verifiedBy: ts.demonstrated ? ts.evidence : "—",
      matchConfidence: ts.demonstrated ? "Medium" as const : "Low" as const,
    }));

    // Build the full match score data object
    const matchScoreData: AIMatchScoreData = {
      overallScore: composite.overallScore,
      overallLabel: composite.overallLabel,
      skillsScore: composite.skillsScore,
      skillsLabel: composite.skillsLabel,
      experienceScore: composite.experienceScore,
      experienceLabel: composite.experienceLabel,
      educationScore: composite.educationScore,
      educationLabel: composite.educationLabel,
      certificationsScore: composite.certificationsScore,
      projectsScore: composite.projectsScore,
      projectsLabel: composite.projectsLabel,
      narrative: llmResult.narrative,
      technicalSkills,
      technicalSkillsCount,
      technicalSkillsTotal,
      transferableSkills,
      transferableCount: transferableSkills.filter((s) => s.candidateHas).length,
      transferableTotal: transferableSkills.length,
      educationDetails: {
        candidateHighest: educationResult.candidateLevel,
        jobRequirement: educationResult.requiredLevel,
        meetsRequirement: educationResult.meetsRequirement,
      },
      scoringBreakdown: composite.scoringBreakdown,
    };

    // ================================================================
    // STEP 5: Save to database
    // ================================================================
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
        certificationsScore: matchScoreData.certificationsScore,
        projectsScore: matchScoreData.projectsScore,
        projectsLabel: matchScoreData.projectsLabel,
        narrative: matchScoreData.narrative,
        technicalSkills: matchScoreData.technicalSkills,
        technicalSkillsCount: matchScoreData.technicalSkillsCount,
        technicalSkillsTotal: matchScoreData.technicalSkillsTotal,
        transferableSkills: matchScoreData.transferableSkills,
        transferableCount: matchScoreData.transferableCount,
        transferableTotal: matchScoreData.transferableTotal,
        educationDetails: matchScoreData.educationDetails,
        scoringBreakdown: matchScoreData.scoringBreakdown as unknown as Prisma.InputJsonValue,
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
        certificationsScore: matchScoreData.certificationsScore,
        projectsScore: matchScoreData.projectsScore,
        projectsLabel: matchScoreData.projectsLabel,
        narrative: matchScoreData.narrative,
        technicalSkills: matchScoreData.technicalSkills,
        technicalSkillsCount: matchScoreData.technicalSkillsCount,
        technicalSkillsTotal: matchScoreData.technicalSkillsTotal,
        transferableSkills: matchScoreData.transferableSkills,
        transferableCount: matchScoreData.transferableCount,
        transferableTotal: matchScoreData.transferableTotal,
        educationDetails: matchScoreData.educationDetails,
        scoringBreakdown: matchScoreData.scoringBreakdown as unknown as Prisma.InputJsonValue,
      },
    });

    // Update the application's matchScore field (0-100 range now)
    await prisma.application.update({
      where: { id: applicationId },
      data: { matchScore: matchScoreData.overallScore },
    });

    return { success: true };
  } catch (error) {
    console.error(`[AI Match] Error calculating score for application ${applicationId}:`, error);
    return { success: false, error: "Failed to calculate AI match score. Please try again." };
  }
}
