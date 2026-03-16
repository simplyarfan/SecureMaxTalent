/**
 * Deterministic Matching Module
 *
 * Performs keyword-based skill matching, education comparison,
 * experience years check, and certification relevance scoring
 * WITHOUT any LLM calls. Fast, consistent, and reproducible.
 */

// ============================================================================
// SKILL SYNONYM MAP (~60 groups)
// ============================================================================

const SKILL_SYNONYMS: Record<string, string[]> = {
  javascript: ["js", "ecmascript", "es6", "es2015", "es2020"],
  typescript: ["ts"],
  react: ["reactjs", "react.js"],
  "react native": ["reactnative"],
  angular: ["angularjs", "angular.js"],
  vue: ["vuejs", "vue.js"],
  "vue.js": ["vue", "vuejs"],
  "next.js": ["nextjs", "next"],
  "nuxt.js": ["nuxtjs", "nuxt"],
  "node.js": ["nodejs", "node"],
  express: ["expressjs", "express.js"],
  nestjs: ["nest.js", "nest"],
  python: ["py", "python3"],
  java: [],
  "c++": ["cpp", "cplusplus"],
  "c#": ["csharp", "c sharp"],
  golang: ["go"],
  rust: [],
  ruby: ["rb"],
  php: [],
  swift: [],
  kotlin: ["kt"],
  scala: [],
  "machine learning": ["ml"],
  "deep learning": ["dl"],
  "artificial intelligence": ["ai"],
  "natural language processing": ["nlp"],
  "computer vision": ["cv"],
  tensorflow: ["tf"],
  pytorch: ["torch"],
  "scikit-learn": ["sklearn"],
  pandas: [],
  numpy: [],
  "amazon web services": ["aws"],
  "google cloud platform": ["gcp", "google cloud"],
  "microsoft azure": ["azure"],
  docker: [],
  kubernetes: ["k8s"],
  terraform: ["tf"],
  ansible: [],
  jenkins: [],
  "ci/cd": ["cicd", "continuous integration", "continuous deployment"],
  "github actions": ["gh actions"],
  git: [],
  github: [],
  gitlab: [],
  postgresql: ["postgres", "psql"],
  mysql: [],
  mongodb: ["mongo"],
  redis: [],
  elasticsearch: ["elastic", "es"],
  dynamodb: [],
  firebase: [],
  graphql: ["gql"],
  "rest api": ["restful", "rest"],
  sql: [],
  nosql: [],
  html: ["html5"],
  css: ["css3"],
  sass: ["scss"],
  tailwind: ["tailwindcss", "tailwind css"],
  bootstrap: [],
  figma: [],
  agile: [],
  scrum: [],
  kanban: [],
  jira: [],
  confluence: [],
  "project management": ["pm"],
  devops: [],
  microservices: [],
  "data science": [],
  "data engineering": [],
  "data analysis": ["data analytics"],
  tableau: [],
  "power bi": ["powerbi"],
  excel: ["microsoft excel"],
  linux: [],
  nginx: [],
  apache: [],
  webpack: [],
  vite: [],
};

// Build a reverse lookup: normalized term -> canonical skill name
const SYNONYM_LOOKUP = new Map<string, string>();
for (const [canonical, synonyms] of Object.entries(SKILL_SYNONYMS)) {
  SYNONYM_LOOKUP.set(canonical.toLowerCase(), canonical);
  for (const syn of synonyms) {
    SYNONYM_LOOKUP.set(syn.toLowerCase(), canonical);
  }
}

// ============================================================================
// TYPES
// ============================================================================

export interface SkillMatchResult {
  skill: string;
  matched: boolean;
  matchType: "exact" | "synonym" | "contains" | "none";
  matchedWith?: string; // the candidate skill that matched
}

export interface SkillsMatchOutput {
  requiredMatches: SkillMatchResult[];
  preferredMatches: SkillMatchResult[];
  requiredMatchRate: number; // 0-1
  preferredMatchRate: number; // 0-1
  unmatchedRequired: string[];
  unmatchedPreferred: string[];
}

export interface EducationComparisonResult {
  score: number; // 0-100
  meetsRequirement: boolean;
  candidateLevel: string;
  requiredLevel: string;
}

export interface ExperienceYearsResult {
  score: number; // 0-100
  candidateYears: number | null;
  requiredYears: number | null;
}

export interface CertificationRelevanceResult {
  score: number; // 0-100
  relevantCerts: string[];
  totalCerts: number;
}

export interface ProjectRelevanceResult {
  score: number; // 0-100
  relevantProjects: string[];
  totalProjects: number;
  projectSkillOverlap: number; // 0-1
}

// ============================================================================
// 1A. SKILL KEYWORD MATCHING
// ============================================================================

function normalizeSkill(skill: string): string {
  return skill.toLowerCase().trim();
}

function getCanonicalSkill(skill: string): string {
  const normalized = normalizeSkill(skill);
  return SYNONYM_LOOKUP.get(normalized) || normalized;
}

function matchSkill(
  jobSkill: string,
  candidateSkills: string[]
): { matched: boolean; matchType: "exact" | "synonym" | "contains" | "none"; matchedWith?: string } {
  const jobNorm = normalizeSkill(jobSkill);
  const jobCanonical = getCanonicalSkill(jobSkill);

  for (const cs of candidateSkills) {
    const csNorm = normalizeSkill(cs);
    const csCanonical = getCanonicalSkill(cs);

    // Exact match (case-insensitive)
    if (jobNorm === csNorm) {
      return { matched: true, matchType: "exact", matchedWith: cs };
    }

    // Synonym match (both map to same canonical)
    if (jobCanonical === csCanonical && jobCanonical !== jobNorm) {
      return { matched: true, matchType: "synonym", matchedWith: cs };
    }

    // Contains match (substring)
    if (csNorm.includes(jobNorm) || jobNorm.includes(csNorm)) {
      // Only if the shorter term is at least 3 chars (avoid matching "r" in "react")
      const shorter = csNorm.length < jobNorm.length ? csNorm : jobNorm;
      if (shorter.length >= 3) {
        return { matched: true, matchType: "contains", matchedWith: cs };
      }
    }
  }

  return { matched: false, matchType: "none" };
}

export function matchSkillsDeterministic(
  candidateSkills: string[],
  jobRequiredSkills: string[],
  jobPreferredSkills: string[]
): SkillsMatchOutput {
  const requiredMatches: SkillMatchResult[] = jobRequiredSkills.map((skill) => {
    const result = matchSkill(skill, candidateSkills);
    return {
      skill,
      matched: result.matched,
      matchType: result.matchType,
      matchedWith: result.matchedWith,
    };
  });

  const preferredMatches: SkillMatchResult[] = jobPreferredSkills.map((skill) => {
    const result = matchSkill(skill, candidateSkills);
    return {
      skill,
      matched: result.matched,
      matchType: result.matchType,
      matchedWith: result.matchedWith,
    };
  });

  const requiredMatched = requiredMatches.filter((m) => m.matched).length;
  const preferredMatched = preferredMatches.filter((m) => m.matched).length;

  return {
    requiredMatches,
    preferredMatches,
    requiredMatchRate: jobRequiredSkills.length > 0 ? requiredMatched / jobRequiredSkills.length : 0,
    preferredMatchRate: jobPreferredSkills.length > 0 ? preferredMatched / jobPreferredSkills.length : 0,
    unmatchedRequired: requiredMatches.filter((m) => !m.matched).map((m) => m.skill),
    unmatchedPreferred: preferredMatches.filter((m) => !m.matched).map((m) => m.skill),
  };
}

// ============================================================================
// 1B. EDUCATION LEVEL COMPARISON
// ============================================================================

const EDUCATION_HIERARCHY: Record<string, number> = {
  phd: 6, doctorate: 6, "ph.d": 6, "ph.d.": 6,
  master: 5, "master's": 5, masters: 5, msc: 5, mba: 5, "m.s.": 5, "m.a.": 5, "m.tech": 5, "m.e.": 5,
  bachelor: 4, "bachelor's": 4, bachelors: 4, bsc: 4, "b.s.": 4, "b.a.": 4, "b.tech": 4, "b.e.": 4, "b.sc": 4,
  associate: 3, "associate's": 3, associates: 3,
  diploma: 2,
  "high school": 1, secondary: 1, "high school diploma": 1,
};

function getEducationLevel(degree: string): number {
  const normalized = degree.toLowerCase().trim();

  // Direct lookup
  if (EDUCATION_HIERARCHY[normalized] !== undefined) {
    return EDUCATION_HIERARCHY[normalized];
  }

  // Partial match
  for (const [key, level] of Object.entries(EDUCATION_HIERARCHY)) {
    if (normalized.includes(key)) {
      return level;
    }
  }

  return 0; // Unknown
}

export function compareEducation(
  candidateDegree: string | undefined,
  jobRequirement: string | undefined
): EducationComparisonResult {
  if (!jobRequirement || jobRequirement === "Not specified" || jobRequirement === "None") {
    return { score: 100, meetsRequirement: true, candidateLevel: candidateDegree || "Unknown", requiredLevel: "Not specified" };
  }

  const candidateLevel = candidateDegree ? getEducationLevel(candidateDegree) : 0;
  const requiredLevel = getEducationLevel(jobRequirement);

  if (requiredLevel === 0) {
    // Can't parse the requirement
    return { score: 100, meetsRequirement: true, candidateLevel: candidateDegree || "Unknown", requiredLevel: jobRequirement };
  }

  const diff = candidateLevel - requiredLevel;

  let score: number;
  if (diff >= 0) {
    score = 100; // Meets or exceeds
  } else if (diff === -1) {
    score = 60;
  } else if (diff === -2) {
    score = 30;
  } else {
    score = 10;
  }

  return {
    score,
    meetsRequirement: diff >= 0,
    candidateLevel: candidateDegree || "Unknown",
    requiredLevel: jobRequirement,
  };
}

// ============================================================================
// 1C. EXPERIENCE YEARS CHECK
// ============================================================================

/**
 * Parse job requirements for experience year patterns like
 * "5+ years", "3-5 years experience", "minimum 3 years"
 */
function parseRequiredYears(requirements: string[]): number | null {
  for (const req of requirements) {
    // "5+ years" or "5 years" or "minimum 5 years"
    const match = req.match(/(\d+)\+?\s*(?:years?|yrs?)/i);
    if (match) {
      return parseInt(match[1]!, 10);
    }
    // "3-5 years"
    const rangeMatch = req.match(/(\d+)\s*[-–]\s*(\d+)\s*(?:years?|yrs?)/i);
    if (rangeMatch) {
      return parseInt(rangeMatch[1]!, 10); // Use the lower bound
    }
  }
  return null;
}

export function scoreExperienceYears(
  candidateYears: number | undefined | null,
  jobRequirements: string[]
): ExperienceYearsResult {
  const requiredYears = parseRequiredYears(jobRequirements);

  if (requiredYears === null) {
    return { score: 50, candidateYears: candidateYears ?? null, requiredYears: null }; // Neutral
  }

  if (candidateYears === undefined || candidateYears === null) {
    return { score: 50, candidateYears: null, requiredYears }; // No data
  }

  const deficit = requiredYears - candidateYears;

  let score: number;
  if (deficit <= 0) {
    score = 100; // Meets or exceeds
  } else if (deficit <= 1) {
    score = 80;
  } else if (deficit <= 2) {
    score = 60;
  } else if (deficit <= 3) {
    score = 40;
  } else {
    score = 20;
  }

  return { score, candidateYears, requiredYears };
}

// ============================================================================
// 1D. CERTIFICATION RELEVANCE
// ============================================================================

export function scoreCertifications(
  candidateCerts: Array<{ name: string; issuer?: string }>,
  jobDescription: string,
  jobRequirements: string[]
): CertificationRelevanceResult {
  if (!candidateCerts || candidateCerts.length === 0) {
    return { score: 0, relevantCerts: [], totalCerts: 0 };
  }

  const allJobText = (jobDescription + " " + jobRequirements.join(" ")).toLowerCase();
  const relevantCerts: string[] = [];

  for (const cert of candidateCerts) {
    const certLower = cert.name.toLowerCase();
    // Check if any significant word from the cert name appears in job text
    const words = certLower.split(/\s+/).filter((w) => w.length > 3);
    const isRelevant = words.some((word) => allJobText.includes(word));
    if (isRelevant) {
      relevantCerts.push(cert.name);
    }
  }

  const score = relevantCerts.length > 0 ? 100 : 50;

  return {
    score,
    relevantCerts,
    totalCerts: candidateCerts.length,
  };
}

// ============================================================================
// 1E. PROJECT RELEVANCE
// ============================================================================

export function scoreProjects(
  projects: Array<{ name: string; description?: string; skills: string[]; achievements: string[] }> | undefined,
  jobRequiredSkills: string[],
  jobDescription: string,
  jobTitle: string
): ProjectRelevanceResult {
  if (!projects || projects.length === 0) {
    return { score: 0, relevantProjects: [], totalProjects: 0, projectSkillOverlap: 0 };
  }

  const allJobText = (jobDescription + " " + jobTitle).toLowerCase();
  const jobSkillsNorm = jobRequiredSkills.map((s) => normalizeSkill(s));
  const relevantProjects: string[] = [];
  let totalSkillOverlap = 0;

  for (const project of projects) {
    const projectText = [project.name, project.description, ...project.achievements].join(" ").toLowerCase();
    const projectSkillsNorm = project.skills.map((s) => normalizeSkill(s));

    // Check skill overlap
    let skillOverlap = 0;
    for (const js of jobSkillsNorm) {
      const jsCanonical = getCanonicalSkill(js);
      for (const ps of projectSkillsNorm) {
        const psCanonical = getCanonicalSkill(ps);
        if (js === ps || jsCanonical === psCanonical || ps.includes(js) || js.includes(ps)) {
          skillOverlap++;
          break;
        }
      }
    }

    // Check if project name/description mentions relevant terms
    const nameWords = project.name.toLowerCase().split(/\s+/).filter((w) => w.length > 3);
    const hasTopicOverlap = nameWords.some((word) => allJobText.includes(word));

    if (skillOverlap > 0 || hasTopicOverlap) {
      relevantProjects.push(project.name);
      totalSkillOverlap += skillOverlap;
    }
  }

  const projectSkillOverlap = jobSkillsNorm.length > 0
    ? Math.min(1, totalSkillOverlap / jobSkillsNorm.length)
    : 0;

  // Score: 100 if multiple relevant projects, 70 if one, 30 if none are relevant but projects exist
  let score: number;
  if (relevantProjects.length >= 2) {
    score = Math.min(100, 70 + projectSkillOverlap * 30);
  } else if (relevantProjects.length === 1) {
    score = Math.min(100, 50 + projectSkillOverlap * 30);
  } else {
    score = 30; // Has projects but none relevant
  }

  return {
    score,
    relevantProjects,
    totalProjects: projects.length,
    projectSkillOverlap,
  };
}
