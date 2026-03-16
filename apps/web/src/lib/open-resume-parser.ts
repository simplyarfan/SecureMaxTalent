// OpenResume-based CV Parser
// Uses the @prolaxu/open-resume-pdf-parser library for accurate PDF parsing
// No AI required - uses feature scoring system
// NOTE: Uses dynamic import to avoid webpack bundling issues with Next.js RSC

import type { ParsedCVData } from "./cv-types";

// Local types for internal use
interface ExperienceEntry {
  title: string;
  company: string;
  location?: string;
  startDate?: string;
  endDate?: string;
  isCurrent: boolean;
  description?: string;
  achievements: string[];
  skills: string[];
}

interface EducationEntry {
  institution: string;
  degree?: string;
  field?: string;
  startDate?: string;
  endDate?: string;
  grade?: string;
  achievements: string[];
}
import { writeFile, unlink, mkdir } from 'fs/promises';
import { join } from 'path';
import { tmpdir } from 'os';
import { randomUUID } from 'crypto';

/**
 * OpenResume Resume type (from the library)
 */
interface OpenResumeResult {
  profile: {
    name: string;
    email: string;
    phone: string;
    url: string;
    summary: string;
    location: string;
  };
  workExperiences: Array<{
    company: string;
    jobTitle: string;
    date: string;
    descriptions: string[];
  }>;
  educations: Array<{
    school: string;
    degree: string;
    date: string;
    gpa: string;
    descriptions: string[];
  }>;
  projects: Array<{
    project: string;
    date: string;
    descriptions: string[];
  }>;
  skills: {
    featuredSkills: Array<{ skill: string; rating: number }>;
    descriptions: string[];
  };
  certifications: string[];
  languages: string[];
  custom: {
    descriptions: string[];
  };
}

/**
 * Parse date string into start and end dates
 * Handles formats like: "Jan 2020 - Dec 2023", "2020 - Present", "May 2021 - Present"
 */
function parseDateRange(dateStr: string): { startDate?: string; endDate?: string; isCurrent: boolean } {
  if (!dateStr) return { isCurrent: false };

  const normalized = dateStr.trim();
  const isCurrent = /present|current|now|ongoing/i.test(normalized);

  // Split by common separators
  const parts = normalized.split(/\s*[-–—]\s*/);

  if (parts.length >= 2) {
    return {
      startDate: parts[0].trim(),
      endDate: isCurrent ? 'Present' : parts[1].trim(),
      isCurrent,
    };
  } else if (parts.length === 1) {
    return {
      endDate: normalized,
      isCurrent,
    };
  }

  return { isCurrent };
}

/**
 * Extract years range (e.g., "2020", "2024")
 */
function extractYears(dateStr: string): { startYear?: string; endYear?: string } {
  if (!dateStr) return {};

  const yearMatches = dateStr.match(/\b(19|20)\d{2}\b/g);

  if (yearMatches && yearMatches.length >= 2) {
    return { startYear: yearMatches[0], endYear: yearMatches[1] };
  } else if (yearMatches && yearMatches.length === 1) {
    if (/present|current|now|ongoing/i.test(dateStr)) {
      return { startYear: yearMatches[0], endYear: 'Present' };
    }
    return { endYear: yearMatches[0] };
  }

  return {};
}

/**
 * Convert OpenResume work experience to our ExperienceEntry format
 */
function convertWorkExperience(exp: OpenResumeResult['workExperiences'][0]): ExperienceEntry {
  const { startDate, endDate, isCurrent } = parseDateRange(exp.date);

  // Join descriptions into a single description text
  const description = exp.descriptions.length > 0
    ? exp.descriptions.join(' ')
    : undefined;

  return {
    title: exp.jobTitle || '',
    company: exp.company || '',
    location: undefined, // OpenResume doesn't extract location separately
    startDate,
    endDate,
    isCurrent,
    description,
    achievements: exp.descriptions,
    skills: [], // Skills are extracted separately in OpenResume
  };
}

/**
 * Convert OpenResume education to our EducationEntry format
 */
function convertEducation(edu: OpenResumeResult['educations'][0]): EducationEntry {
  const { startYear, endYear } = extractYears(edu.date);

  // Try to split degree into degree type and field
  let degree = edu.degree;
  let field: string | undefined;

  // Common patterns: "Bachelor of Computer Science", "B.S. in Computer Science"
  const degreeMatch = edu.degree.match(/^(Bachelor'?s?|Master'?s?|Ph\.?D\.?|B\.?S\.?|B\.?A\.?|M\.?S\.?|M\.?A\.?|M\.?B\.?A\.?|Associate'?s?)\s*(?:of|in)?\s*(.+)?$/i);
  if (degreeMatch) {
    degree = degreeMatch[1];
    field = degreeMatch[2]?.trim();
  }

  return {
    institution: edu.school || '',
    degree,
    field,
    startDate: startYear,
    endDate: endYear,
    grade: edu.gpa || undefined,
    achievements: edu.descriptions,
  };
}

/**
 * Extract skills from OpenResume skills object
 */
function extractSkillsList(skills: OpenResumeResult['skills']): string[] {
  const skillList: string[] = [];

  // Add featured skills
  for (const fs of skills.featuredSkills) {
    if (fs.skill && fs.skill.trim()) {
      skillList.push(fs.skill.trim());
    }
  }

  // Parse skill descriptions (often comma-separated lists)
  for (const desc of skills.descriptions) {
    const tokens = desc.split(/[,;|]/).map(s => s.trim()).filter(s => s && s.length < 40);
    skillList.push(...tokens);
  }

  // Deduplicate (case-insensitive)
  const seen = new Set<string>();
  return skillList.filter(skill => {
    const lower = skill.toLowerCase();
    if (seen.has(lower)) return false;
    seen.add(lower);
    return true;
  });
}

/**
 * Calculate years of experience from work experience entries
 */
function calculateExperienceYears(experiences: ExperienceEntry[]): number | undefined {
  const years: number[] = [];

  for (const exp of experiences) {
    if (exp.startDate) {
      const yearMatch = exp.startDate.match(/\b(19|20)\d{2}\b/);
      if (yearMatch) {
        years.push(parseInt(yearMatch[0], 10));
      }
    }
  }

  if (years.length > 0) {
    const minYear = Math.min(...years);
    const currentYear = new Date().getFullYear();
    return currentYear - minYear;
  }

  return undefined;
}

/**
 * Extract LinkedIn URL from profile URL or text
 */
function extractLinkedInUrl(url: string): string | undefined {
  if (!url) return undefined;

  // Check if it's a LinkedIn URL
  if (url.toLowerCase().includes('linkedin.com')) {
    let linkedinUrl = url;
    if (!linkedinUrl.startsWith('http')) {
      linkedinUrl = 'https://' + linkedinUrl;
    }
    return linkedinUrl;
  }

  return undefined;
}

/**
 * Extract portfolio/GitHub URL from profile URL
 */
function extractPortfolioUrl(url: string): string | undefined {
  if (!url) return undefined;

  // Skip if it's LinkedIn
  if (url.toLowerCase().includes('linkedin.com')) {
    return undefined;
  }

  // Check for GitHub
  if (url.toLowerCase().includes('github.com')) {
    let githubUrl = url;
    if (!githubUrl.startsWith('http')) {
      githubUrl = 'https://' + githubUrl;
    }
    return githubUrl;
  }

  // Any other URL could be a portfolio
  if (url.includes('.')) {
    let portfolioUrl = url;
    if (!portfolioUrl.startsWith('http')) {
      portfolioUrl = 'https://' + portfolioUrl;
    }
    return portfolioUrl;
  }

  return undefined;
}

/**
 * Parse a PDF file using the OpenResume library
 * @param pdfBuffer - The PDF file as a Buffer
 * @returns Parsed CV data in our standard format
 */
export async function parsePDFWithOpenResume(pdfBuffer: Buffer): Promise<ParsedCVData> {
  // Create a temporary file for the PDF
  // OpenResume's parseResumeFromPdf uses pdfjs which can accept file paths
  const tempDir = join(tmpdir(), 'apex-talent-cv-parser');

  // Ensure temp directory exists
  await mkdir(tempDir, { recursive: true });

  const tempFilePath = join(tempDir, `cv-${randomUUID()}.pdf`);

  try {
    // Write the buffer to a temporary file
    await writeFile(tempFilePath, pdfBuffer);

    // Dynamically import the library to avoid webpack bundling issues in Next.js RSC
    const { parseResumeFromPdf } = await import('@prolaxu/open-resume-pdf-parser');

    // Parse using OpenResume
    const result = await parseResumeFromPdf(tempFilePath) as OpenResumeResult;

    // Convert to our ParsedCVData format
    const experience = result.workExperiences.map(convertWorkExperience);
    const education = result.educations.map(convertEducation);
    const skills = extractSkillsList(result.skills);

    // Derive current title and company from most recent experience
    let currentTitle: string | undefined;
    let currentCompany: string | undefined;

    if (experience.length > 0) {
      const current = experience.find(e => e.isCurrent) || experience[0];
      currentTitle = current.title || undefined;
      currentCompany = current.company || undefined;
    }

    // Calculate experience years
    const experienceYears = calculateExperienceYears(experience);

    // Extract LinkedIn and portfolio URLs
    const linkedinUrl = extractLinkedInUrl(result.profile.url);
    const portfolioUrl = !linkedinUrl ? extractPortfolioUrl(result.profile.url) : undefined;

    return {
      fullName: result.profile.name || 'Unknown',
      email: result.profile.email || '',
      phone: result.profile.phone || undefined,
      location: result.profile.location || undefined,
      linkedinUrl,
      portfolioUrl,
      summary: result.profile.summary || undefined,
      currentTitle,
      currentCompany,
      experienceYears,
      skills,
      experience,
      education,
      certifications: [],
    };
  } finally {
    // Clean up the temporary file
    try {
      await unlink(tempFilePath);
    } catch {
      // Ignore cleanup errors
    }
  }
}

/**
 * Async wrapper for the parser (for backward compatibility)
 */
export async function parsePDFAsync(pdfBuffer: Buffer): Promise<ParsedCVData> {
  return parsePDFWithOpenResume(pdfBuffer);
}
