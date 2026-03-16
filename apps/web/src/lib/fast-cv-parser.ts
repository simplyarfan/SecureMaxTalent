import type { ParsedCVData } from "./cv-types";

interface ParseCVOptions {
  fileName?: string;
}

type CertificationEntry = NonNullable<ParsedCVData["certifications"]>[number];

type SectionName =
  | "header"
  | "summary"
  | "experience"
  | "education"
  | "skills"
  | "certifications"
  | "projects"
  | "other";

type SectionMap = Record<SectionName, string[]>;

const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;
const PHONE_REGEX =
  /(?:\+?\d{1,3}[-.\s]?)?\(?\d{2,4}\)?[-.\s]?\d{3,4}[-.\s]?\d{3,4}/;
const LINKEDIN_REGEX = /(?:https?:\/\/)?(?:www\.)?linkedin\.com\/in\/[\w-]+/i;
const WEB_URL_REGEX =
  /(?:https?:\/\/)?(?:www\.)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/[^\s|]*)?/gi;

const DATE_PART =
  "(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)[a-z]*\\s+\\d{4}|\\d{1,2}\\/\\d{4}|\\d{4}";
const DATE_RANGE_REGEX = new RegExp(
  `(${DATE_PART})\\s*[-–—]\\s*(${DATE_PART}|Present|Current|Now|Ongoing)`,
  "i"
);
const YEAR_RANGE_REGEX = /\b(19|20)\d{2}\s*[-–—]\s*(19|20)\d{2}\b/;
const YEAR_REGEX = /\b(19|20)\d{2}\b/g;
const MONTH_YEAR_REGEX = new RegExp(
  `(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)[a-z]*\\s+\\d{4}|\\d{4}`,
  "i"
);

const TITLE_REGEX =
  /\b(?:Senior|Junior|Lead|Principal|Staff|Associate|Assistant|Applied|Chief|Head|VP|Director|Product)?\s*(?:[A-Za-z+/#.-]+\s+){0,5}(?:Engineer|Developer|Manager|Scientist|Analyst|Architect|Consultant|Designer|Specialist|Intern|Researcher|Administrator|Coordinator|Officer)\b/i;
const COMPANY_INDICATOR_REGEX =
  /\b(?:Technologies|Technology|Solutions|Labs?|Ltd\.?|LLC|Inc\.?|Corp\.?|Corporation|Company|Group|Systems|Services|University|Institute|Academy|Bank|Agency|Studio|Media|Enterprises?|Learning)\b/i;
const INSTITUTION_REGEX =
  /\b([A-Z][A-Za-z&.'()\- ]{1,120}(?:University|College|Institute|School|Academy|Polytechnic)(?:\s+of\s+[A-Z][A-Za-z&.'()\- ]+)?)\b/;
const DEGREE_REGEX =
  /\b(Bachelor(?:'s)?|Master(?:'s)?|Doctor(?:ate)?|Ph\.?D|MBA|B\.?Sc|B\.?E|B\.?Tech|M\.?Sc|M\.?E|M\.?Tech|Associate|Diploma|Certificate)\b/i;

const COMMON_SKILLS = [
  "JavaScript",
  "TypeScript",
  "Python",
  "Java",
  "C#",
  "C++",
  "Go",
  "Rust",
  "SQL",
  "React",
  "Next.js",
  "Node.js",
  "Express",
  "NestJS",
  "Django",
  "Flask",
  "FastAPI",
  "HTML",
  "CSS",
  "Tailwind",
  "Redux",
  "GraphQL",
  "REST",
  "PostgreSQL",
  "MySQL",
  "MongoDB",
  "Redis",
  "Docker",
  "Kubernetes",
  "AWS",
  "Azure",
  "GCP",
  "Terraform",
  "Git",
  "GitHub",
  "CI/CD",
  "Jenkins",
  "GitHub Actions",
  "Jest",
  "Cypress",
  "Playwright",
  "React Native",
  "Flutter",
  "TensorFlow",
  "PyTorch",
  "Machine Learning",
  "NLP",
  "LangChain",
  "RAG",
  "OpenAI",
  "Llama",
  "Groq",
];

const COMMON_SKILLS_LOWER = new Set(COMMON_SKILLS.map((skill) => skill.toLowerCase()));

const STOP_NAME_WORDS = new Set([
  "resume",
  "curriculum",
  "vitae",
  "cv",
  "profile",
  "summary",
  "objective",
]);

const NAME_PARTICLES = new Set([
  "al",
  "bin",
  "ibn",
  "bint",
  "de",
  "del",
  "da",
  "dos",
  "van",
  "von",
]);

function clean(value?: string | null): string | undefined {
  if (!value) return undefined;
  const normalized = value.replace(/\s+/g, " ").trim();
  return normalized.length > 0 ? normalized : undefined;
}

function sanitizeLine(line: string): string {
  return line
    .replace(/\u00A0/g, " ")
    .replace(/[•·▪◦]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeUrl(url?: string): string | undefined {
  const cleaned = clean(url);
  if (!cleaned) return undefined;
  if (cleaned.startsWith("http://") || cleaned.startsWith("https://")) return cleaned;
  return `https://${cleaned}`;
}

function titleCase(word: string): string {
  if (!word) return word;
  if (word.length === 1) return word.toUpperCase();
  return word[0].toUpperCase() + word.slice(1).toLowerCase();
}

function normalizeNameToken(token: string): string {
  const normalized = sanitizeLine(token);
  if (!normalized) return "";
  if (/^[A-Z]{1,2}$/.test(normalized)) return normalized.toUpperCase();
  return normalized
    .split("-")
    .map((part) =>
      part
        .split("'")
        .map((piece) => titleCase(piece))
        .join("'")
    )
    .join("-");
}

function normalizeName(name: string): string {
  const raw = sanitizeLine(name);
  if (!raw) return "Unknown";

  const tokens = raw.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return "Unknown";

  const upperTokenCount = tokens.filter((token) => token === token.toUpperCase()).length;
  const shouldNormalizeCasing = upperTokenCount >= Math.ceil(tokens.length * 0.6);

  if (!shouldNormalizeCasing) return raw;

  return tokens
    .map((token, index) => {
      const lower = token.toLowerCase();
      if (index > 0 && NAME_PARTICLES.has(lower)) return lower;
      return normalizeNameToken(token);
    })
    .join(" ");
}

function guessNameFromFileName(fileName?: string): string | undefined {
  if (!fileName) return undefined;

  const withoutExt = fileName.replace(/\.[^.]+$/, "");
  const tokens = withoutExt
    .split(/[_\-. ]+/)
    .map((token) => token.trim())
    .filter(Boolean)
    .filter((token) => !/^\d+$/.test(token))
    .filter((token) => !/^(resume|cv|final|updated|latest|version|v\d+)$/i.test(token));

  if (tokens.length < 2) return undefined;
  return normalizeName(tokens.join(" "));
}

function isSectionHeader(line: string): SectionName | null {
  const normalized = line
    .toLowerCase()
    .replace(/\([^)]*\)/g, "")
    .replace(/[:\-]+$/g, "")
    .trim();

  if (!normalized) return null;
  if (/^(professional\s+summary|summary|profile|objective|about)$/i.test(normalized)) return "summary";
  if (/^(work\s+experience|professional\s+experience|experience|employment\s+history)$/i.test(normalized)) {
    return "experience";
  }
  if (/^(education|academic\s+background|academic\s+history)$/i.test(normalized)) return "education";
  if (/^(skills|technical\s+skills|core\s+skills|competencies)$/i.test(normalized)) return "skills";
  if (/^(certifications?|licenses?|credentials?)$/i.test(normalized)) return "certifications";
  if (/^(projects?)$/i.test(normalized)) return "projects";
  return null;
}

function splitSections(lines: string[]): SectionMap {
  const sections: SectionMap = {
    header: [],
    summary: [],
    experience: [],
    education: [],
    skills: [],
    certifications: [],
    projects: [],
    other: [],
  };

  let currentSection: SectionName = "header";
  for (const line of lines) {
    const section = isSectionHeader(line);
    if (section) {
      currentSection = section;
      continue;
    }
    sections[currentSection].push(line);
  }

  return sections;
}

function isLikelyName(line: string, email?: string): boolean {
  if (!line || line.length < 4 || line.length > 60) return false;
  if (email && line.includes(email)) return false;
  if (/@|https?:\/\/|www\./i.test(line)) return false;
  if (/\d{2,}/.test(line)) return false;
  if (/[|]/.test(line)) return false;
  if (TITLE_REGEX.test(line)) return false;

  const words = line.split(/\s+/).filter(Boolean);
  if (words.length < 2 || words.length > 5) return false;
  if (words.some((word) => STOP_NAME_WORDS.has(word.toLowerCase()))) return false;

  const alphaWords = words.filter((word) => /^[A-Za-z'`-]+$/.test(word));
  return alphaWords.length >= Math.max(2, words.length - 1);
}

function extractName(lines: string[], headerLines: string[], email?: string, fileName?: string): string {
  const candidates = [...headerLines.slice(0, 12), ...lines.slice(0, 12)];
  for (const line of candidates) {
    if (isLikelyName(line, email)) return normalizeName(line);
  }

  return guessNameFromFileName(fileName) || "Unknown";
}

function splitTokens(text: string): string[] {
  return text
    .split(/[,;|•·▪◦\n\t]/)
    .map((token) => sanitizeLine(token))
    .filter(Boolean);
}

function dedupeCI(values: string[]): string[] {
  const seen = new Set<string>();
  const output: string[] = [];
  for (const value of values) {
    const cleaned = sanitizeLine(value);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    output.push(cleaned);
  }
  return output;
}

function extractSkills(text: string, sections: SectionMap): string[] {
  const found = new Set<string>();

  const skillSource = sections.skills.length > 0 ? sections.skills.join("\n") : text;
  const tokens = splitTokens(skillSource);

  for (const token of tokens) {
    const tokenLower = token.toLowerCase();
    for (const skill of COMMON_SKILLS) {
      const skillLower = skill.toLowerCase();
      const pattern = new RegExp(`\\b${skill.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
      if (pattern.test(token) || tokenLower === skillLower) {
        found.add(skill);
      }
    }
  }

  if (found.size < 8) {
    for (const skill of COMMON_SKILLS) {
      const pattern = new RegExp(`\\b${skill.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
      if (pattern.test(text)) found.add(skill);
    }
  }

  return Array.from(found);
}

function countSkillLikeWords(text: string): number {
  const tokens = text
    .toLowerCase()
    .split(/[^a-z0-9.+#/-]+/)
    .map((token) => token.trim())
    .filter(Boolean);

  let count = 0;
  for (const token of tokens) {
    if (COMMON_SKILLS_LOWER.has(token)) count++;
  }
  return count;
}

function isLikelyLocation(text: string): boolean {
  if (!text) return false;
  if (/\d/.test(text)) return false;
  if (!text.includes(",")) return false;
  if (text.length > 80) return false;
  return /^[A-Za-z\s.'-]+,\s*[A-Za-z\s.'-]+$/.test(text);
}

function normalizeLocation(text: string): string | undefined {
  const cleaned = clean(text);
  if (!cleaned) return undefined;
  const normalized = cleaned.replace(/\s*\|\s*$/, "");
  return isLikelyLocation(normalized) ? normalized : undefined;
}

function looksInvalidCompany(text: string): boolean {
  if (!text) return true;
  if (text.length < 2 || text.length > 110) return true;
  if (isLikelyLocation(text)) return true;
  if (/\bexact keyword\b/i.test(text) || /\bkeyword matching\b/i.test(text)) return true;
  if (countSkillLikeWords(text) >= 2) return true;
  return false;
}

function pickCompanyFromToken(token: string): string | undefined {
  const cleaned = sanitizeLine(token)
    .replace(/\s*[-–—]\s*$/, "")
    .replace(/\s*\|\s*$/, "");
  if (!cleaned) return undefined;
  if (looksInvalidCompany(cleaned)) return undefined;

  if (TITLE_REGEX.test(cleaned) && !/\bat\b/i.test(cleaned)) {
    return undefined;
  }

  if (COMPANY_INDICATOR_REGEX.test(cleaned)) {
    return cleaned;
  }

  const words = cleaned.split(/\s+/);
  if (words.length >= 2 && words.length <= 8 && !TITLE_REGEX.test(cleaned)) {
    const capitalized = words.filter((word) => /^[A-Z][A-Za-z&.'-]*$/.test(word));
    if (capitalized.length >= 2) return cleaned;
  }

  return undefined;
}

function normalizeRoleTitle(text?: string): string | undefined {
  const cleaned = clean(text);
  if (!cleaned) return undefined;

  let candidate = cleaned.split("|")[0].trim();

  const atMatch = candidate.match(/^(.*?)\s+at\s+(.+)$/i);
  if (atMatch) {
    candidate = atMatch[1].trim();
  }

  const dashParts = candidate.split(/\s*[-–—]\s*/);
  if (dashParts.length >= 2 && TITLE_REGEX.test(dashParts[0])) {
    candidate = dashParts[0].trim();
  }

  const titleMatch = candidate.match(TITLE_REGEX);
  if (titleMatch) return sanitizeLine(titleMatch[0]);

  return candidate.split(/\s+/).length <= 8 ? candidate : undefined;
}

function getDateLineIndexes(lines: string[]): number[] {
  const indexes: number[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (DATE_RANGE_REGEX.test(lines[i]) || YEAR_RANGE_REGEX.test(lines[i])) {
      indexes.push(i);
    }
  }
  return indexes;
}

function parseDateFromLine(line: string): {
  startDate?: string;
  endDate?: string;
  isCurrent: boolean;
  lineWithoutDate: string;
} {
  const dateMatch = line.match(DATE_RANGE_REGEX) || line.match(YEAR_RANGE_REGEX);
  if (!dateMatch) {
    return {
      isCurrent: false,
      lineWithoutDate: sanitizeLine(line),
    };
  }

  const matchedText = dateMatch[0];
  const lineWithoutDate = sanitizeLine(line.replace(matchedText, " "));

  const rangeMatch = matchedText.match(DATE_RANGE_REGEX);
  const startDate = clean(rangeMatch?.[1] || matchedText.split(/[-–—]/)[0]);
  const rawEnd = clean(rangeMatch?.[2] || matchedText.split(/[-–—]/)[1]);
  const isCurrent = /present|current|now|ongoing/i.test(rawEnd || "");

  return {
    startDate,
    endDate: isCurrent ? "Present" : rawEnd,
    isCurrent,
    lineWithoutDate,
  };
}

function extractExperienceDescription(lines: string[], startIdx: number, endIdx: number): string | undefined {
  const descriptionParts: string[] = [];
  for (let i = startIdx + 1; i < endIdx; i++) {
    const line = lines[i];
    if (!line) continue;
    if (isSectionHeader(line)) break;
    if (DATE_RANGE_REGEX.test(line) || YEAR_RANGE_REGEX.test(line)) break;
    if (i + 1 < endIdx && (DATE_RANGE_REGEX.test(lines[i + 1]) || YEAR_RANGE_REGEX.test(lines[i + 1]))) {
      if (normalizeRoleTitle(line)) break;
    }
    if (line.length < 10) continue;
    descriptionParts.push(line);
    if (descriptionParts.join(" ").length > 1200) break;
  }
  return clean(descriptionParts.join(" "));
}

function extractExperience(sections: SectionMap, allLines: string[]): ParsedCVData["experience"] {
  const baseLines =
    sections.experience.length > 0
      ? sections.experience
      : allLines.filter((line) => !INSTITUTION_REGEX.test(line));

  const entries: ParsedCVData["experience"] = [];
  const dateIndexes = getDateLineIndexes(baseLines);

  for (let d = 0; d < dateIndexes.length; d++) {
    const idx = dateIndexes[d];
    const line = baseLines[idx];
    const nextBoundary = d + 1 < dateIndexes.length ? dateIndexes[d + 1] : baseLines.length;
    const { startDate, endDate, isCurrent, lineWithoutDate } = parseDateFromLine(line);

    const prev1 = baseLines[idx - 1] || "";
    const prev2 = baseLines[idx - 2] || "";
    const title =
      normalizeRoleTitle(prev1) || normalizeRoleTitle(prev2) || normalizeRoleTitle(lineWithoutDate);

    const lineTokens = lineWithoutDate
      .split(/\s*\|\s*/)
      .map((token) => sanitizeLine(token))
      .filter(Boolean);
    const nearbyTokens = [prev1, prev2]
      .flatMap((value) => value.split(/\s*\|\s*/))
      .map((token) => sanitizeLine(token))
      .filter(Boolean);

    let company: string | undefined;
    let location: string | undefined;

    for (const token of lineTokens) {
      if (!location) {
        const maybeLocation = normalizeLocation(token);
        if (maybeLocation) {
          location = maybeLocation;
          continue;
        }
      }
      if (!company) {
        const maybeCompany = pickCompanyFromToken(token);
        if (maybeCompany) company = maybeCompany;
      }
    }

    if (!company) {
      for (const token of nearbyTokens) {
        const maybeCompany = pickCompanyFromToken(token);
        if (maybeCompany) {
          company = maybeCompany;
          break;
        }
      }
    }

    if (!location) {
      const fromNearby = nearbyTokens.map((token) => normalizeLocation(token)).find(Boolean);
      location = fromNearby;
    }

    if (!title || !company) continue;

    entries.push({
      title,
      company,
      location,
      startDate,
      endDate,
      isCurrent,
      description: extractExperienceDescription(baseLines, idx, nextBoundary),
      achievements: [],
      skills: [],
    });
  }

  const deduped = new Map<string, ParsedCVData["experience"][number]>();
  for (const entry of entries) {
    const key = `${entry.title.toLowerCase()}|${entry.company.toLowerCase()}|${(entry.startDate || "").toLowerCase()}`;
    if (!deduped.has(key)) deduped.set(key, entry);
  }

  return Array.from(deduped.values()).slice(0, 10);
}

function normalizeDegreeLabel(rawDegree: string): string {
  const value = sanitizeLine(rawDegree);
  if (/^b(\.|achelor)/i.test(value)) return "Bachelor";
  if (/^m(\.|aster)/i.test(value)) return "Master";
  if (/^ph/i.test(value) || /doctor/i.test(value)) return "PhD";
  if (/^mba/i.test(value)) return "MBA";
  return titleCase(value);
}

function extractDegreeAndField(text: string): { degree?: string; field?: string } {
  const normalized = sanitizeLine(text.replace(/([a-z])([A-Z])/g, "$1 $2"));
  const degreeMatch = normalized.match(
    /\b(Bachelor(?:'s)?|Master(?:'s)?|Doctor(?:ate)?|Ph\.?D|MBA|B\.?Sc|B\.?E|B\.?Tech|M\.?Sc|M\.?E|M\.?Tech|Associate|Diploma|Certificate)\b(?:\s*(?:of|in)\s+([^|,]+))?/i
  );

  if (!degreeMatch) return {};

  const degree = normalizeDegreeLabel(degreeMatch[1]);
  let field = clean(degreeMatch[2]);
  if (field) {
    field = sanitizeLine(
      field
        .replace(/\b(University|College|Institute|School|Academy)\b.*$/i, "")
        .replace(/\s+/g, " ")
    );
  }

  return { degree, field: clean(field) };
}

function extractEducationAchievements(lines: string[], startIdx: number, endIdx: number): string[] {
  const achievements: string[] = [];
  for (let i = startIdx + 1; i < endIdx; i++) {
    const line = lines[i];
    if (!line) continue;
    if (isSectionHeader(line)) break;
    if (DATE_RANGE_REGEX.test(line) || YEAR_RANGE_REGEX.test(line)) break;
    if (line.length < 10) continue;
    achievements.push(line);
  }
  return dedupeCI(achievements).slice(0, 6);
}

function extractEducation(sections: SectionMap, allLines: string[]): ParsedCVData["education"] {
  const lines =
    sections.education.length > 0
      ? sections.education
      : allLines.filter((line) => INSTITUTION_REGEX.test(line) || DEGREE_REGEX.test(line));

  const entries: ParsedCVData["education"] = [];
  const dateIndexes = getDateLineIndexes(lines);

  for (let d = 0; d < dateIndexes.length; d++) {
    const idx = dateIndexes[d];
    const line = lines[idx];
    const nextBoundary = d + 1 < dateIndexes.length ? dateIndexes[d + 1] : lines.length;

    const institutionFromCurrent = line.match(INSTITUTION_REGEX)?.[1];
    const institutionFromPrev = lines[idx - 1]?.match(INSTITUTION_REGEX)?.[1];
    const institutionFromNext = lines[idx + 1]?.match(INSTITUTION_REGEX)?.[1];
    const institution = clean(
      institutionFromCurrent || institutionFromPrev || institutionFromNext
    );
    if (!institution) continue;

    const degreeSource = [lines[idx - 1], lines[idx - 2], line].find((value) =>
      DEGREE_REGEX.test(value || "")
    );
    const { degree, field } = extractDegreeAndField(degreeSource || "");

    const years = line.match(YEAR_REGEX) || [];
    const achievements = extractEducationAchievements(lines, idx, nextBoundary);
    const grade = achievements.find((item) =>
      /\b(gpa|cgpa|grade|distinction|honou?rs?)\b/i.test(item)
    );

    entries.push({
      institution,
      degree,
      field,
      startDate: years.length > 1 ? years[0] : undefined,
      endDate: years.length > 0 ? years[years.length - 1] : undefined,
      grade,
      achievements,
    });
  }

  if (entries.length === 0) {
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const institution = line.match(INSTITUTION_REGEX)?.[1];
      if (!institution) continue;

      const { degree, field } = extractDegreeAndField(lines[i - 1] || lines[i + 1] || "");
      const years = line.match(YEAR_REGEX) || [];

      entries.push({
        institution: sanitizeLine(institution),
        degree,
        field,
        startDate: years.length > 1 ? years[0] : undefined,
        endDate: years.length > 0 ? years[years.length - 1] : undefined,
        achievements: [],
      });
    }
  }

  const deduped = new Map<string, ParsedCVData["education"][number]>();
  for (const entry of entries) {
    const key = `${entry.institution.toLowerCase()}|${(entry.startDate || "").toLowerCase()}|${(entry.endDate || "").toLowerCase()}`;
    if (!deduped.has(key)) deduped.set(key, entry);
  }

  return Array.from(deduped.values()).slice(0, 8);
}

function looksLikeCertificationLine(line: string): boolean {
  if (line.length < 6) return false;
  if (isSectionHeader(line) === "certifications") return false;
  if (/\|/.test(line) && MONTH_YEAR_REGEX.test(line)) return true;
  return /\b(certified|certification|certificate|credential|license)\b/i.test(line);
}

function extractCertifications(sections: SectionMap, allLines: string[]): CertificationEntry[] {
  const sourceLines =
    sections.certifications.length > 0
      ? sections.certifications
      : allLines.filter((line) => looksLikeCertificationLine(line));

  const entries: CertificationEntry[] = [];

  for (const line of sourceLines) {
    if (!looksLikeCertificationLine(line)) continue;

    const tokens = line
      .split(/\s*[|•·▪◦]\s*/)
      .map((token) => sanitizeLine(token))
      .filter(Boolean);
    if (tokens.length === 0) continue;

    const rawDate = tokens.find((token) => MONTH_YEAR_REGEX.test(token));
    const issueDate = clean(rawDate?.match(MONTH_YEAR_REGEX)?.[0] || "");

    const nameToken = tokens[0];
    const issuerToken =
      tokens.length > 1
        ? tokens.find((token) => token !== nameToken && token !== rawDate && !/^https?:\/\//i.test(token))
        : undefined;

    const normalizedName = clean(nameToken);
    if (!normalizedName || normalizedName.length < 3) continue;

    const urlToken = tokens.find((token) => /^https?:\/\//i.test(token));
    entries.push({
      name: normalizedName,
      issuer: clean(issuerToken),
      issueDate,
      credentialUrl: clean(urlToken),
    });
  }

  const deduped = new Map<string, CertificationEntry>();
  for (const entry of entries) {
    const key = `${entry.name.toLowerCase()}|${(entry.issuer || "").toLowerCase()}`;
    if (!deduped.has(key)) deduped.set(key, entry);
  }

  return Array.from(deduped.values()).slice(0, 12);
}

function extractLocation(lines: string[], experiences: ParsedCVData["experience"]): string | undefined {
  for (const line of lines.slice(0, 20)) {
    const direct = normalizeLocation(line);
    if (direct) return direct;

    const tokens = line.split(/\s*\|\s*/);
    for (const token of tokens) {
      const fromToken = normalizeLocation(token);
      if (fromToken) return fromToken;
    }
  }

  const fromExperience = experiences.find((entry) => !!entry.location)?.location;
  return clean(fromExperience);
}

function extractSummary(sections: SectionMap): string | undefined {
  if (sections.summary.length === 0) return undefined;
  return clean(
    sections.summary
      .filter((line) => line.length >= 20)
      .slice(0, 6)
      .join(" ")
  );
}

function calculateExperienceYears(experience: ParsedCVData["experience"]): number | undefined {
  const years: number[] = [];
  for (const entry of experience) {
    if (!entry.startDate) continue;
    const match = entry.startDate.match(/\b(19|20)\d{2}\b/);
    if (match) years.push(parseInt(match[0], 10));
  }
  if (years.length === 0) return undefined;
  const minYear = Math.min(...years);
  const currentYear = new Date().getFullYear();
  const calculated = currentYear - minYear;
  return calculated > 0 && calculated < 60 ? calculated : undefined;
}

function isLikelyEmailDomain(url: string): boolean {
  const lower = url.toLowerCase();
  return (
    lower.includes("gmail.com") ||
    lower.includes("outlook.com") ||
    lower.includes("hotmail.com") ||
    lower.includes("yahoo.com") ||
    lower.includes("icloud.com")
  );
}

export function parseCVFromText(text: string, options: ParseCVOptions = {}): ParsedCVData {
  const normalizedText = text.replace(/\r\n/g, "\n").replace(/\u00A0/g, " ");
  const lines = normalizedText
    .split("\n")
    .map((line) => sanitizeLine(line))
    .filter(Boolean);
  const sections = splitSections(lines);

  const email = normalizedText.match(EMAIL_REGEX)?.[0] || "";
  const phone = clean(normalizedText.match(PHONE_REGEX)?.[0]);
  const linkedinUrl = normalizeUrl(normalizedText.match(LINKEDIN_REGEX)?.[0]);
  const textWithoutEmails = normalizedText.replace(EMAIL_REGEX, " ");

  const urls = dedupeCI(
    (textWithoutEmails.match(WEB_URL_REGEX) || [])
      .filter((url) => !url.includes("@"))
      .map((url) => normalizeUrl(url) || "")
  );
  const nonLinkedinUrls = urls.filter((url) => !url.toLowerCase().includes("linkedin.com"));
  const portfolioUrl =
    nonLinkedinUrls.find((url) => url.toLowerCase().includes("github.com")) ||
    nonLinkedinUrls.find((url) => !isLikelyEmailDomain(url));

  const fullName = extractName(lines, sections.header, email, options.fileName);
  const skills = extractSkills(normalizedText, sections);
  const experience = extractExperience(sections, lines);
  const education = extractEducation(sections, lines);
  const certifications = extractCertifications(sections, lines);
  const summary = extractSummary(sections);
  const location = extractLocation(lines, experience);
  const experienceYears = calculateExperienceYears(experience);

  let currentTitle: string | undefined;
  let currentCompany: string | undefined;
  if (experience.length > 0) {
    const current = experience.find((entry) => entry.isCurrent) || experience[0];
    currentTitle = clean(current.title);
    currentCompany = clean(current.company);
  }

  return {
    fullName,
    email,
    phone,
    location,
    linkedinUrl,
    portfolioUrl,
    summary,
    currentTitle,
    currentCompany,
    experienceYears,
    skills,
    experience,
    education,
    certifications,
  };
}
