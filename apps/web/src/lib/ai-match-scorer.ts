/**
 * Composite Scoring Module
 *
 * Combines deterministic and LLM layer results into a final 0-100 score
 * using a weighted formula.
 *
 * Formula:
 *   Skills (35%) + Experience (25%) + Education (15%) + Projects (15%) + Certs (10%)
 */

import type { PrismaClient } from "@prisma/client";

// ============================================================================
// TYPES
// ============================================================================

export interface CompositeScoreInput {
  // Deterministic results
  deterministicSkillMatchRate: number; // 0-1 (fraction of required skills matched deterministically)
  preferredSkillMatchRate: number; // 0-1
  educationScore: number; // 0-100
  experienceYearsScore: number; // 0-100
  certificationsScore: number; // 0-100
  projectsScore: number; // 0-100

  // LLM results
  llmInferredMatchCount: number; // how many additional skills the LLM inferred
  totalRequiredSkills: number;
  llmExperienceRelevance: number; // 0-100
}

export interface CompositeScoreOutput {
  overallScore: number; // 0-100
  overallLabel: string;
  skillsScore: number; // 0-100
  skillsLabel: string;
  experienceScore: number; // 0-100
  experienceLabel: string;
  educationScore: number; // 0-100
  educationLabel: string;
  certificationsScore: number; // 0-100
  projectsScore: number; // 0-100
  projectsLabel: string;
  scoringBreakdown: {
    weights: { skills: number; experience: number; education: number; projects: number; certs: number };
    components: {
      skills: { deterministicRate: number; inferredBonus: number; preferredBonus: number; final: number };
      experience: { yearsScore: number; relevanceScore: number; final: number };
      education: { final: number };
      projects: { final: number };
      certs: { final: number };
    };
  };
}

// ============================================================================
// SCORE-TO-LABEL MAPPING
// ============================================================================

export function scoreToLabel(score: number): string {
  if (score >= 85) return "Excellent match";
  if (score >= 70) return "Good match";
  if (score >= 50) return "Fair match";
  if (score >= 30) return "Poor match";
  return "Weak match";
}

export function scoreToBadgeColor(score: number): string {
  if (score >= 85) return "#059669"; // Dark green
  if (score >= 70) return "#10B981"; // Green
  if (score >= 50) return "#F59E0B"; // Amber
  if (score >= 30) return "#F97316"; // Orange
  return "#EF4444"; // Red
}

export function scoreToPillClass(score: number): string {
  if (score >= 85) return "bg-[#059669] text-white"; // Excellent
  if (score >= 70) return "bg-[#10B981] text-white"; // Good
  if (score >= 50) return "bg-[#F59E0B] text-white"; // Fair
  if (score >= 30) return "bg-[#F97316] text-white"; // Poor
  return "bg-[#EF4444] text-white"; // Weak
}

/**
 * Check if a score is from the legacy 1-5 scale
 */
export function isLegacyScore(score: number): boolean {
  return score >= 1 && score <= 5;
}

// ============================================================================
// WEIGHTS
// ============================================================================

const WEIGHTS = {
  skills: 0.35,
  experience: 0.25,
  education: 0.15,
  projects: 0.15,
  certs: 0.10,
} as const;

// ============================================================================
// COMPOSITE SCORER
// ============================================================================

export function calculateCompositeScore(input: CompositeScoreInput): CompositeScoreOutput {
  // --- Skills Score (0-100) ---
  // Deterministic matches count at full weight
  // LLM-inferred matches count at 70% weight
  const deterministicMatches = input.totalRequiredSkills > 0
    ? input.deterministicSkillMatchRate * input.totalRequiredSkills
    : 0;
  const inferredMatches = input.llmInferredMatchCount * 0.7;
  const totalEffectiveMatches = deterministicMatches + inferredMatches;
  const baseSkillsScore = input.totalRequiredSkills > 0
    ? (totalEffectiveMatches / input.totalRequiredSkills) * 100
    : 50; // No skills required = neutral

  // Preferred skills bonus: up to +15 points
  const preferredBonus = input.preferredSkillMatchRate * 15;
  const skillsScore = Math.min(100, Math.round(baseSkillsScore + preferredBonus));

  // --- Experience Score (0-100) ---
  // Blend of years check (40%) + LLM domain relevance (60%)
  const experienceScore = Math.round(
    input.experienceYearsScore * 0.4 + input.llmExperienceRelevance * 0.6
  );

  // --- Education Score (0-100) ---
  const educationScore = Math.round(input.educationScore);

  // --- Projects Score (0-100) ---
  const projectsScore = Math.round(input.projectsScore);

  // --- Certifications Score (0-100) ---
  const certificationsScore = Math.round(input.certificationsScore);

  // --- Overall Weighted Score ---
  const overallScore = Math.round(
    skillsScore * WEIGHTS.skills +
    experienceScore * WEIGHTS.experience +
    educationScore * WEIGHTS.education +
    projectsScore * WEIGHTS.projects +
    certificationsScore * WEIGHTS.certs
  );

  // Clamp to 0-100
  const clampedScore = Math.max(0, Math.min(100, overallScore));

  return {
    overallScore: clampedScore,
    overallLabel: scoreToLabel(clampedScore),
    skillsScore,
    skillsLabel: scoreToLabel(skillsScore),
    experienceScore,
    experienceLabel: scoreToLabel(experienceScore),
    educationScore,
    educationLabel: input.educationScore === 100 && (!input.educationScore || input.educationScore === 100)
      ? "Not Required"
      : scoreToLabel(educationScore),
    certificationsScore,
    projectsScore,
    projectsLabel: scoreToLabel(projectsScore),
    scoringBreakdown: {
      weights: WEIGHTS,
      components: {
        skills: {
          deterministicRate: input.deterministicSkillMatchRate,
          inferredBonus: input.llmInferredMatchCount,
          preferredBonus: Math.round(preferredBonus),
          final: skillsScore,
        },
        experience: {
          yearsScore: input.experienceYearsScore,
          relevanceScore: input.llmExperienceRelevance,
          final: experienceScore,
        },
        education: { final: educationScore },
        projects: { final: projectsScore },
        certs: { final: certificationsScore },
      },
    },
  };
}

// ============================================================================
// PERCENTILE CALCULATION (read-time, not write-time)
// ============================================================================

/**
 * Calculate the percentile rank for a given score within a job's applicants.
 * Call this at read-time so it auto-updates as new applications come in.
 *
 * @param prisma - Prisma client instance
 * @param jobId - The job to compare within
 * @param score - The candidate's overall score
 * @returns Percentile (0-100), or null if fewer than 3 scored applicants
 */
export async function calculatePercentile(
  prisma: PrismaClient,
  jobId: string,
  score: number
): Promise<number | null> {
  const [total, below] = await Promise.all([
    prisma.aIMatchScore.count({
      where: { application: { jobId } },
    }),
    prisma.aIMatchScore.count({
      where: {
        application: { jobId },
        overallScore: { lt: score },
      },
    }),
  ]);

  if (total < 3) return null; // Not enough data for meaningful percentile
  if (total <= 1) return 100;

  return Math.round((below / total) * 100);
}
