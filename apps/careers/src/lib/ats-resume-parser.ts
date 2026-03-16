/**
 * ATS Resume Parser - TypeScript Implementation
 * Based on the reference implementation for production-grade resume parsing
 */

import type { ParsedCVData, ExperienceEntry, EducationEntry, CertificationEntry } from './cv-parser';
import { writeFile, unlink, mkdir } from 'fs/promises';
import { join } from 'path';
import { tmpdir } from 'os';
import { randomUUID } from 'crypto';

// Cache pdfjs module
let pdfjsModule: typeof import('pdfjs-dist/legacy/build/pdf.mjs') | null = null;
async function getPdfjs() {
  if (!pdfjsModule) {
    pdfjsModule = await import('pdfjs-dist/legacy/build/pdf.mjs');
  }
  return pdfjsModule;
}

// Extract text from PDF using file:// URL (Node.js compatible)
async function extractTextFromPdf(buffer: Buffer): Promise<string> {
  const pdfjs = await getPdfjs();

  // Set workerSrc to empty string to use fake worker (required for Node.js)
  // This must be set before calling getDocument
  if (!pdfjs.GlobalWorkerOptions.workerSrc) {
    pdfjs.GlobalWorkerOptions.workerSrc = 'data:,'; // Empty data URL acts as fake worker
  }

  // Create temp directory
  const tempDir = join(tmpdir(), 'apex-talent-ats-parser');
  await mkdir(tempDir, { recursive: true });

  // Write buffer to temp file (pdfjs Node.js build requires file:// URLs)
  const tempFilePath = join(tempDir, `cv-${randomUUID()}.pdf`);
  await writeFile(tempFilePath, buffer);

  try {
    // Use file:// URL for Node.js pdfjs
    const fileUrl = `file://${tempFilePath}`;
    const pdf = await pdfjs.getDocument({ url: fileUrl, isEvalSupported: false }).promise;

    const textParts: string[] = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const textContent = await page.getTextContent();
      const pageText = textContent.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ');
      textParts.push(pageText);
    }

    return textParts.join('\n');
  } finally {
    // Clean up temp file
    try {
      await unlink(tempFilePath);
    } catch {
      // Ignore cleanup errors
    }
  }
}

// ============================================================================
// TYPE DEFINITIONS
// ============================================================================

export interface ContactInfo {
  name: string;
  email: string;
  phone: string;
  location: string;
  linkedin: string;
  github: string;
  portfolio: string;
}

export interface WorkExperience {
  jobTitle: string;
  company: string;
  location: string;
  startDate: string;
  endDate: string;
  duration: string;
  isCurrent: boolean;
  responsibilities: string[];
}

export interface Education {
  degree: string;
  institution: string;
  location: string;
  startDate: string;
  endDate: string;
  gpa: string;
  major: string;
}

export interface Project {
  title: string;
  description: string;
  technologies: string[];
  duration: string;
  role: string;
  url: string;
}

export interface Certification {
  name: string;
  issuer: string;
  date: string;
  credentialId: string;
}

export interface ResumeData {
  contact: ContactInfo;
  summary: string;
  skills: Record<string, string[]>;
  workExperience: WorkExperience[];
  education: Education[];
  projects: Project[];
  certifications: Certification[];
  languages: string[];
  interests: string[];
}

// ============================================================================
// PATTERN MATCHER
// ============================================================================

class PatternMatcher {
  // Contact patterns
  static readonly EMAIL_PATTERN = /[\w.-]+@[\w.-]+\.\w+/;
  static readonly PHONE_PATTERN = /(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}/;
  static readonly LINKEDIN_PATTERN = /(?:linkedin\.com\/in\/|linkedin\.com\/pub\/)[\w-]+/i;
  static readonly GITHUB_PATTERN = /(?:github\.com\/)[\w-]+/i;
  static readonly URL_PATTERN = /https?:\/\/[^\s]+/g;

  // Date patterns
  static readonly DATE_MONTH_YEAR = /\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*[\s,]+\d{4}\b/gi;
  static readonly DATE_MM_YYYY = /\b\d{1,2}\/\d{4}\b/g;
  static readonly DATE_YYYY = /\b(19|20)\d{2}\b/g;
  static readonly DATE_PRESENT = /\b(?:Present|Current|Now|Today)\b/gi;
  static readonly DATE_RANGE = /\d{1,2}\/\d{4}\s*[-–—]\s*(?:\d{1,2}\/\d{4}|Present|Current)/gi;

  // Other patterns
  static readonly DURATION_PATTERN = /\(?\d+\s*(?:years?|yrs?|months?|mos?)\)?/gi;
  static readonly GPA_PATTERN = /(?:GPA|CGPA|Grade|Score)[:\s]*(\d+\.?\d*)\s*(?:\/\s*(\d+\.?\d*))?/i;
  static readonly BULLET_POINT = /^[\-•·*]\s*/;

  // Section header patterns
  static readonly SECTION_HEADERS = [
    /\b(?:WORK\s+)?EXPERIENCE\b/i,
    /\b(?:PROFESSIONAL\s+)?EXPERIENCE\b/i,
    /\bEMPLOYMENT\s+HISTORY\b/i,
    /\bEDUCATION\b/i,
    /\b(?:ACADEMIC\s+)?BACKGROUND\b/i,
    /\bSKILLS?\b/i,
    /\b(?:TECHNICAL\s+)?SKILLS?\b/i,
    /\bCOMPETENCIES\b/i,
    /\bPROJECTS?\b/i,
    /\b(?:COLLEGE\s+)?PROJECTS?\b/i,
    /\bCERTIFICATIONS?\b/i,
    /\bCERTIFICATES?\b/i,
    /\bLANGUAGES?\b/i,
    /\bINTERESTS?\b/i,
    /\bHOBBIES\b/i,
    /\bSUMMARY\b/i,
    /\bOBJECTIVE\b/i,
    /\bPROFILE\b/i,
    /\bCONTACT\b/i,
  ];

  static extractEmail(text: string): string | null {
    const match = text.match(this.EMAIL_PATTERN);
    return match ? match[0] : null;
  }

  static extractPhone(text: string): string | null {
    const match = text.match(this.PHONE_PATTERN);
    return match ? match[0] : null;
  }

  static extractLinkedIn(text: string): string | null {
    const match = text.match(this.LINKEDIN_PATTERN);
    return match ? `https://${match[0]}` : null;
  }

  static extractGitHub(text: string): string | null {
    const match = text.match(this.GITHUB_PATTERN);
    return match ? `https://${match[0]}` : null;
  }

  static extractDates(text: string): string[] {
    const dates: string[] = [];

    const monthYearMatches = text.match(this.DATE_MONTH_YEAR);
    if (monthYearMatches) dates.push(...monthYearMatches);

    const mmYyyyMatches = text.match(this.DATE_MM_YYYY);
    if (mmYyyyMatches) dates.push(...mmYyyyMatches);

    const yyyyMatches = text.match(this.DATE_YYYY);
    if (yyyyMatches) dates.push(...yyyyMatches);

    if (this.DATE_PRESENT.test(text)) {
      dates.push('Present');
    }

    return dates;
  }

  static isSectionHeader(line: string): boolean {
    const trimmed = line.trim();
    // Section headers are usually short and match patterns
    if (trimmed.length > 50 || trimmed.length < 3) return false;
    return this.SECTION_HEADERS.some(pattern => pattern.test(trimmed));
  }

  static extractUrls(text: string): string[] {
    const matches = text.match(this.URL_PATTERN);
    return matches || [];
  }

  static cleanBulletPoint(text: string): string {
    return text.replace(this.BULLET_POINT, '').trim();
  }

  static hasBulletPoint(line: string): boolean {
    return this.BULLET_POINT.test(line);
  }

  static extractGpa(text: string): string | null {
    const match = text.match(this.GPA_PATTERN);
    if (match) {
      const gpa = match[1];
      const scale = match[2] || '4.0';
      return `${gpa}/${scale}`;
    }
    return null;
  }

  static splitByDelimiters(text: string): string[] {
    return text
      .split(/[,;|]/)
      .map(item => item.trim())
      .filter(item => item.length > 0);
  }
}

// ============================================================================
// SECTION SPLITTER
// ============================================================================

class SectionSplitter {
  private text: string;
  private lines: string[];
  private sections: Record<string, string>;

  constructor(text: string) {
    this.text = text;
    this.lines = text.split('\n').map(line => line.trim());
    this.sections = {};
  }

  split(): Record<string, string> {
    const sectionIndices = this.findSectionHeaders();

    // Extract text for each section
    for (let i = 0; i < sectionIndices.length; i++) {
      const [sectionName, startIdx] = sectionIndices[i];

      // Find end index (start of next section or end of document)
      const endIdx =
        i + 1 < sectionIndices.length ? sectionIndices[i + 1][1] : this.lines.length;

      // Join lines for this section
      const sectionText = this.lines.slice(startIdx + 1, endIdx).join('\n');
      this.sections[sectionName] = sectionText;
    }

    return this.sections;
  }

  private findSectionHeaders(): Array<[string, number]> {
    const headers: Array<[string, number]> = [];

    for (let idx = 0; idx < this.lines.length; idx++) {
      const line = this.lines[idx];

      // Check if line matches any section header pattern
      if (PatternMatcher.isSectionHeader(line)) {
        const sectionName = this.normalizeSectionName(line);
        headers.push([sectionName, idx]);
      }
    }

    return headers;
  }

  private normalizeSectionName(header: string): string {
    const normalized = header.toUpperCase().trim();

    const mappings: Record<string, string[]> = {
      EXPERIENCE: [
        'WORK EXPERIENCE',
        'PROFESSIONAL EXPERIENCE',
        'EMPLOYMENT HISTORY',
        'EMPLOYMENT',
        'EXPERIENCE',
      ],
      EDUCATION: ['ACADEMIC BACKGROUND', 'EDUCATION'],
      SKILLS: ['TECHNICAL SKILLS', 'COMPETENCIES', 'SKILLS', 'SKILL'],
      PROJECTS: ['PROJECTS', 'PROJECT', 'COLLEGE PROJECTS'],
      CERTIFICATIONS: ['CERTIFICATIONS', 'CERTIFICATES', 'CERTIFICATION'],
      LANGUAGES: ['LANGUAGES', 'LANGUAGE'],
      INTERESTS: ['INTERESTS', 'HOBBIES', 'INTEREST'],
      SUMMARY: ['SUMMARY', 'OBJECTIVE', 'PROFILE', 'ABOUT'],
      CONTACT: ['CONTACT', 'CONTACT INFORMATION'],
    };

    for (const [standard, variations] of Object.entries(mappings)) {
      for (const variation of variations) {
        if (normalized.includes(variation)) {
          return standard;
        }
      }
    }

    return normalized;
  }

  getSectionNames(): string[] {
    return Object.keys(this.sections);
  }

  hasSection(sectionName: string): boolean {
    return sectionName in this.sections;
  }

  getSection(sectionName: string): string | undefined {
    return this.sections[sectionName];
  }
}

// ============================================================================
// CONTACT PARSER
// ============================================================================

class ContactParser {
  static parse(text: string, contactSection?: string): ContactInfo {
    const searchText = this.getSearchText(text, contactSection);

    const contact: ContactInfo = {
      name: this.extractName(text),
      email: PatternMatcher.extractEmail(searchText) || '',
      phone: PatternMatcher.extractPhone(searchText) || '',
      location: this.extractLocation(searchText),
      linkedin: PatternMatcher.extractLinkedIn(searchText) || '',
      github: PatternMatcher.extractGitHub(searchText) || '',
      portfolio: this.extractPortfolio(searchText),
    };

    return contact;
  }

  private static getSearchText(text: string, contactSection?: string): string {
    const firstLines = text.split('\n').slice(0, 30).join('\n');
    return contactSection ? `${firstLines}\n${contactSection}` : firstLines;
  }

  private static extractName(text: string): string {
    const lines = text.split('\n');

    for (const line of lines.slice(0, 10)) {
      const trimmed = line.trim();

      // Check if it looks like a name (not email, not too long, not a section header)
      if (
        trimmed.length > 3 &&
        trimmed.length < 50 &&
        !/[@\d]/.test(trimmed) &&
        !/^(Resume|CV|Curriculum)/i.test(trimmed) &&
        !PatternMatcher.isSectionHeader(trimmed)
      ) {
        return trimmed;
      }
    }

    return '';
  }

  private static extractLocation(text: string): string {
    const lines = text.split('\n');
    const locationKeywords = ['Address', 'Location', 'City', 'State', 'Country'];

    for (const line of lines.slice(0, 30)) {
      if (
        locationKeywords.some(keyword =>
          line.toLowerCase().includes(keyword.toLowerCase())
        )
      ) {
        const location = line.replace(/(?:Address|Location):/gi, '').trim();
        if (location && location.length > 2) {
          return location;
        }
      }

      // Check for common location patterns (City, State/Country)
      const locationPattern = /([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*),\s*([A-Z]{2,}|[A-Z][a-z]+)/;
      const match = line.match(locationPattern);
      if (match) {
        return match[0];
      }
    }

    return '';
  }

  private static extractPortfolio(text: string): string {
    const urls = PatternMatcher.extractUrls(text);
    const portfolioUrls = urls.filter(
      url => !url.includes('linkedin.com') && !url.includes('github.com')
    );
    return portfolioUrls[0] || '';
  }
}

// ============================================================================
// EXPERIENCE PARSER
// ============================================================================

class ExperienceParser {
  static parse(experienceText: string): WorkExperience[] {
    if (!experienceText) return [];

    const experiences: WorkExperience[] = [];
    const lines = experienceText.split('\n').filter(l => l.trim());

    // Find date ranges to identify individual entries
    let currentExp: Partial<WorkExperience> | null = null;
    let responsibilities: string[] = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;

      // Check for date pattern (indicates new entry)
      const dateMatch = line.match(/\d{1,2}\/\d{4}\s*[-–—]\s*(?:\d{1,2}\/\d{4}|Present|Current)/i);
      if (dateMatch) {
        // Save previous experience
        if (currentExp && (currentExp.company || currentExp.jobTitle)) {
          currentExp.responsibilities = responsibilities;
          experiences.push(currentExp as WorkExperience);
        }

        // Parse date range
        const dates = dateMatch[0].split(/[-–—]/);
        const startDate = dates[0].trim();
        const endDate = dates[1]?.trim() || '';
        const isCurrent = /Present|Current/i.test(endDate);

        // Look for company and job title in surrounding lines
        const prevLine = i > 0 ? lines[i - 1].trim() : '';
        const nextLine = i < lines.length - 1 ? lines[i + 1].trim() : '';
        const sameLine = line.replace(dateMatch[0], '').trim();

        currentExp = {
          jobTitle: '',
          company: '',
          location: '',
          startDate,
          endDate,
          duration: dateMatch[0],
          isCurrent,
          responsibilities: [],
        };

        // Try to extract company and title from context
        // Format often is: "Company Name" then "Job Title" or vice versa
        if (sameLine) {
          // Same line has more content (likely company)
          if (sameLine.includes(',') || /Remote|Hybrid|On-?Site/i.test(sameLine)) {
            const parts = sameLine.split(/[-,]/);
            currentExp.company = parts[0].trim();
            currentExp.location = parts.slice(1).join(',').trim();
          } else {
            currentExp.company = sameLine;
          }
        }

        // Next line often has job title
        if (nextLine && !PatternMatcher.hasBulletPoint(nextLine) && nextLine.length < 100) {
          if (!currentExp.jobTitle) {
            currentExp.jobTitle = nextLine;
          }
        }

        responsibilities = [];
      } else if (currentExp) {
        // Check if this is a responsibility
        if (PatternMatcher.hasBulletPoint(line) || (line.length > 20 && /[a-z]/.test(line))) {
          const cleaned = PatternMatcher.cleanBulletPoint(line);
          if (cleaned.length > 10) {
            responsibilities.push(cleaned);
          }
        } else if (!currentExp.jobTitle && line.length < 80) {
          // Might be job title
          currentExp.jobTitle = line;
        }
      }
    }

    // Save last experience
    if (currentExp && (currentExp.company || currentExp.jobTitle)) {
      currentExp.responsibilities = responsibilities;
      experiences.push(currentExp as WorkExperience);
    }

    return experiences;
  }
}

// ============================================================================
// EDUCATION PARSER
// ============================================================================

class EducationParser {
  static parse(educationText: string): Education[] {
    if (!educationText) return [];

    const education: Education[] = [];
    const lines = educationText.split('\n').filter(l => l.trim());

    let currentEdu: Partial<Education> | null = null;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;

      // Check for date pattern (indicates new entry)
      const dateMatch = line.match(/\d{1,2}\/\d{4}\s*(?:to|[-–—])\s*\d{1,2}\/\d{4}/i);
      if (dateMatch) {
        // Save previous education
        if (currentEdu && (currentEdu.degree || currentEdu.institution)) {
          education.push(currentEdu as Education);
        }

        // Parse dates
        const dates = dateMatch[0].split(/to|[-–—]/i);
        const startDate = dates[0].trim();
        const endDate = dates[1]?.trim() || '';

        currentEdu = {
          degree: '',
          institution: '',
          location: '',
          startDate,
          endDate,
          gpa: '',
          major: '',
        };

        // Look at next line for degree/institution
        const nextLine = i < lines.length - 1 ? lines[i + 1].trim() : '';
        if (nextLine && !nextLine.match(/\d{1,2}\/\d{4}/)) {
          currentEdu.degree = nextLine;
        }
      } else if (currentEdu) {
        // Look for degree keywords
        const degreeKeywords = ['Bachelor', 'Master', 'PhD', 'Diploma', 'Degree', 'B.S.', 'M.S.', 'B.A.', 'M.A.', 'High School'];
        const institutionKeywords = ['University', 'College', 'School', 'Institute', 'Academy', 'MIT'];

        if (degreeKeywords.some(kw => line.includes(kw)) && !currentEdu.degree) {
          currentEdu.degree = line;
        } else if (institutionKeywords.some(kw => line.includes(kw)) && !currentEdu.institution) {
          const parts = line.split(/[-,]/);
          currentEdu.institution = parts[0].trim();
          if (parts.length > 1) {
            currentEdu.location = parts.slice(1).join(',').trim();
          }
        }

        // Look for GPA
        const gpa = PatternMatcher.extractGpa(line);
        if (gpa) {
          currentEdu.gpa = gpa;
        }
      } else {
        // No date found yet, might be degree or institution line
        const degreeKeywords = ['Bachelor', 'Master', 'PhD', 'Diploma', 'Degree', 'B.S.', 'M.S.', 'B.A.', 'M.A.', 'High School'];
        const institutionKeywords = ['University', 'College', 'School', 'Institute', 'Academy', 'MIT'];

        if (degreeKeywords.some(kw => line.includes(kw)) || institutionKeywords.some(kw => line.includes(kw))) {
          currentEdu = {
            degree: degreeKeywords.some(kw => line.includes(kw)) ? line : '',
            institution: institutionKeywords.some(kw => line.includes(kw)) ? line : '',
            location: '',
            startDate: '',
            endDate: '',
            gpa: '',
            major: '',
          };
        }
      }
    }

    // Save last education
    if (currentEdu && (currentEdu.degree || currentEdu.institution)) {
      education.push(currentEdu as Education);
    }

    return education;
  }
}

// ============================================================================
// SKILLS PARSER
// ============================================================================

class SkillsParser {
  static parse(skillsText: string): Record<string, string[]> {
    if (!skillsText) return {};

    const skills: Record<string, string[]> = {};
    const lines = skillsText.split('\n');
    let currentCategory = 'General';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;

      // Check if line is a category (contains colon)
      if (trimmed.includes(':')) {
        const colonIndex = trimmed.indexOf(':');
        const category = trimmed.substring(0, colonIndex).trim();
        const skillText = trimmed.substring(colonIndex + 1).trim();

        currentCategory = category;
        skills[currentCategory] = [];

        if (skillText) {
          const items = PatternMatcher.splitByDelimiters(skillText);
          skills[currentCategory].push(...items);
        }
      } else {
        // Add to current category
        if (!skills[currentCategory]) {
          skills[currentCategory] = [];
        }

        const skillItems = PatternMatcher.splitByDelimiters(trimmed);
        skills[currentCategory].push(...skillItems);
      }
    }

    // Clean empty categories
    for (const [key, value] of Object.entries(skills)) {
      if (value.length === 0) {
        delete skills[key];
      }
    }

    return skills;
  }
}

// ============================================================================
// PROJECTS PARSER
// ============================================================================

class ProjectsParser {
  static parse(projectText: string): Project[] {
    if (!projectText) return [];

    const projects: Project[] = [];
    const lines = projectText.split('\n');
    let currentProject: Project | null = null;

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;

      // Check if line is a project title
      if (
        /(?:Title|Project):/i.test(trimmed) ||
        /Semester/i.test(trimmed) ||
        (trimmed.length < 100 && /^[A-Z]/.test(trimmed) && !PatternMatcher.hasBulletPoint(trimmed) && !trimmed.includes(':'))
      ) {
        if (currentProject && currentProject.title) {
          projects.push(currentProject);
        }

        currentProject = {
          title: trimmed.replace(/(?:Title|Project):\s*/i, '').trim(),
          description: '',
          technologies: [],
          duration: '',
          role: '',
          url: '',
        };
      } else if (currentProject) {
        if (/(?:Domain|Technologies|Tools|Stack):/i.test(trimmed)) {
          const techText = trimmed.split(':', 2)[1]?.trim() || '';
          currentProject.technologies = PatternMatcher.splitByDelimiters(techText);
        } else if (/Role:/i.test(trimmed)) {
          currentProject.role = trimmed.split(':', 2)[1]?.trim() || '';
        } else if (/URL|Link|Demo:/i.test(trimmed)) {
          const urls = PatternMatcher.extractUrls(trimmed);
          if (urls.length > 0) {
            currentProject.url = urls[0];
          }
        } else if (PatternMatcher.hasBulletPoint(trimmed) || trimmed.length > 20) {
          const cleaned = PatternMatcher.cleanBulletPoint(trimmed);
          if (currentProject.description) {
            currentProject.description += ' ' + cleaned;
          } else {
            currentProject.description = cleaned;
          }
        }
      }
    }

    if (currentProject && currentProject.title) {
      projects.push(currentProject);
    }

    return projects;
  }
}

// ============================================================================
// CERTIFICATIONS PARSER
// ============================================================================

class CertificationsParser {
  static parse(certText: string): Certification[] {
    if (!certText) return [];

    const certifications: Certification[] = [];
    const lines = certText.split('\n');

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.length < 5) continue;

      const cert: Certification = {
        name: '',
        issuer: '',
        date: '',
        credentialId: '',
      };

      // Format: "Certification Name | Issuer"
      if (trimmed.includes('|')) {
        const parts = trimmed.split('|');
        cert.name = parts[0].trim();
        cert.issuer = parts.length > 1 ? parts[1].trim() : '';
      } else {
        cert.name = trimmed;
      }

      // Extract issuer from common patterns
      const issuers = [
        'Udemy', 'Coursera', 'LinkedIn', 'Microsoft', 'AWS',
        'Google', 'Redis', 'Oracle', 'Cisco', 'CompTIA', 'Allison', 'Redis Uni'
      ];

      for (const issuer of issuers) {
        if (trimmed.toLowerCase().includes(issuer.toLowerCase())) {
          cert.issuer = issuer;
          break;
        }
      }

      // Extract dates
      const dates = PatternMatcher.extractDates(trimmed);
      if (dates.length > 0) {
        cert.date = dates[0];
      }

      certifications.push(cert);
    }

    return certifications;
  }
}

// ============================================================================
// MAIN RESUME PARSER
// ============================================================================

class ResumeParser {
  private text: string = '';
  private sections: Record<string, string> = {};
  private resumeData: ResumeData | null = null;

  async parseFromBuffer(buffer: Buffer): Promise<ResumeData> {
    // Extract text using pdfjs-dist
    this.text = await extractTextFromPdf(buffer);

    // Split into sections
    const splitter = new SectionSplitter(this.text);
    this.sections = splitter.split();

    // Parse each section
    this.resumeData = {
      contact: this.parseContact(),
      summary: this.parseSummary(),
      skills: this.parseSkills(),
      workExperience: this.parseWorkExperience(),
      education: this.parseEducation(),
      projects: this.parseProjects(),
      certifications: this.parseCertifications(),
      languages: this.parseLanguages(),
      interests: this.parseInterests(),
    };

    return this.resumeData;
  }

  private parseContact(): ContactInfo {
    return ContactParser.parse(this.text, this.sections['CONTACT']);
  }

  private parseSummary(): string {
    const summarySection = this.sections['SUMMARY'] || '';
    if (summarySection) {
      const lines = summarySection
        .split('\n')
        .map(l => l.trim())
        .filter(l => l);
      return lines.slice(0, 5).join(' ');
    }
    return '';
  }

  private parseSkills(): Record<string, string[]> {
    return SkillsParser.parse(this.sections['SKILLS'] || '');
  }

  private parseWorkExperience(): WorkExperience[] {
    return ExperienceParser.parse(this.sections['EXPERIENCE'] || '');
  }

  private parseEducation(): Education[] {
    return EducationParser.parse(this.sections['EDUCATION'] || '');
  }

  private parseProjects(): Project[] {
    return ProjectsParser.parse(this.sections['PROJECTS'] || '');
  }

  private parseCertifications(): Certification[] {
    return CertificationsParser.parse(this.sections['CERTIFICATIONS'] || '');
  }

  private parseLanguages(): string[] {
    const langText = this.sections['LANGUAGES'] || '';
    if (!langText) return [];
    const languages = PatternMatcher.splitByDelimiters(langText.replace(/\n/g, ','));
    return languages.filter(lang => lang.length > 1);
  }

  private parseInterests(): string[] {
    const interestText = this.sections['INTERESTS'] || '';
    if (!interestText) return [];
    const interests = PatternMatcher.splitByDelimiters(interestText.replace(/\n/g, ','));
    return interests.filter(interest => interest.length > 2);
  }

  getData(): ResumeData {
    if (!this.resumeData) {
      throw new Error('Resume not parsed yet.');
    }
    return this.resumeData;
  }
}

// ============================================================================
// CONVERT TO LEGACY FORMAT
// ============================================================================

function convertToLegacyFormat(data: ResumeData): ParsedCVData {
  // Flatten skills from categories
  const allSkills: string[] = [];
  for (const [, skills] of Object.entries(data.skills)) {
    allSkills.push(...skills);
  }

  // Convert work experience
  const experience: ExperienceEntry[] = data.workExperience.map(exp => ({
    title: exp.jobTitle,
    company: exp.company,
    location: exp.location || undefined,
    startDate: exp.startDate || undefined,
    endDate: exp.endDate || undefined,
    isCurrent: exp.isCurrent,
    description: exp.responsibilities.join('\n'),
    achievements: [],
    skills: [],
  }));

  // Convert education
  const education: EducationEntry[] = data.education.map(edu => ({
    institution: edu.institution,
    degree: edu.degree || undefined,
    field: edu.major || undefined,
    startDate: edu.startDate || undefined,
    endDate: edu.endDate || undefined,
    grade: edu.gpa || undefined,
    achievements: [],
  }));

  // Convert certifications
  const certifications: CertificationEntry[] = data.certifications.map(cert => ({
    name: cert.name,
    issuer: cert.issuer || undefined,
    date: cert.date || undefined,
    credentialId: cert.credentialId || undefined,
  }));

  // Get current position from first work experience
  const currentJob = data.workExperience.find(exp => exp.isCurrent) || data.workExperience[0];
  const currentTitle = currentJob?.jobTitle || undefined;
  const currentCompany = currentJob?.company || undefined;

  // Calculate experience years
  let experienceYears: number | undefined;
  if (data.workExperience.length > 0) {
    const years = data.workExperience.reduce((acc, exp) => {
      const duration = exp.duration.match(/\((\d+)\s*(?:Months?|Years?)\)/i);
      if (duration) {
        const num = parseInt(duration[1]);
        const isYears = /years?/i.test(duration[0]);
        return acc + (isYears ? num : num / 12);
      }
      return acc;
    }, 0);
    experienceYears = Math.round(years) || undefined;
  }

  return {
    fullName: data.contact.name || '',
    email: data.contact.email || '',
    phone: data.contact.phone || undefined,
    location: data.contact.location || undefined,
    linkedinUrl: data.contact.linkedin || undefined,
    portfolioUrl: data.contact.github || data.contact.portfolio || undefined,
    summary: data.summary || undefined,
    currentTitle,
    currentCompany,
    experienceYears,
    skills: allSkills,
    experience,
    education,
    certifications,
  };
}

// ============================================================================
// MAIN EXPORT
// ============================================================================

export async function parseResumeFromPdf(pdfBuffer: Buffer): Promise<ParsedCVData> {
  const parser = new ResumeParser();
  const data = await parser.parseFromBuffer(pdfBuffer);
  return convertToLegacyFormat(data);
}

export { ResumeParser };
