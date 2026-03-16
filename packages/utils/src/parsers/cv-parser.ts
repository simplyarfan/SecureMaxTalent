// Intelligent CV Parser - Regex-based, NO AI
// Extracts candidate information from CV/Resume files verbatim

// ============================================================================
// TYPES & INTERFACES
// ============================================================================

export interface CVValidationResult {
  isValid: boolean;
  confidence: 'high' | 'medium' | 'low';
  detectedType: 'cv' | 'cover_letter' | 'invoice' | 'letter' | 'proposal' | 'contract' | 'report' | 'appreciation' | 'recommendation' | 'other';
  message?: string;
  details: {
    hasEmail: boolean;
    hasPhone: boolean;
    hasWorkExperience: boolean;
    hasEducation: boolean;
    hasSkills: boolean;
    hasCVSectionHeaders: boolean;
    hasNegativeIndicators: boolean;
    negativeIndicatorType?: string;
    textLength: number;
    cvScore: number;
  };
}

export interface ProjectEntry {
  name: string;
  role?: string;
  url?: string;
  description?: string;
  achievements: string[];
  skills: string[];
  startDate?: string;
  endDate?: string;
}

export interface ParsedCVData {
  // Basic info
  fullName: string;
  email: string;
  phone?: string;
  location?: string;
  linkedinUrl?: string;
  portfolioUrl?: string;
  summary?: string;
  currentTitle?: string;
  currentCompany?: string;
  experienceYears?: number;
  // Core fields
  skills: string[];
  experience: ExperienceEntry[];
  education: EducationEntry[];
  certifications: CertificationEntry[];
  projects?: ProjectEntry[];
  additionalInfo?: Record<string, string[]>; // e.g. { languages: [...], volunteering: [...], awards: [...] }
}

export interface ExperienceEntry {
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

export interface EducationEntry {
  institution: string;
  degree?: string;
  field?: string;
  startDate?: string;
  endDate?: string;
  grade?: string;
  achievements: string[];
}

export interface CertificationEntry {
  name: string;
  issuer?: string;
  issueDate?: string;
  expiryDate?: string;
  credentialId?: string;
  credentialUrl?: string;
}

// ============================================================================
// PATTERNS & CONSTANTS
// ============================================================================

// CV Section Headers - Must have at least one of these
const CV_SECTION_HEADERS = [
  /\b(professional\s+)?experience\b/i,
  /\b(work\s+)?history\b/i,
  /\bemployment(\s+history)?\b/i,
  /\beducation(al)?\s*(background|history)?\b/i,
  /\bacademic\s+(background|qualifications)\b/i,
  /\b(technical\s+)?skills\b/i,
  /\bcore\s+competencies\b/i,
  /\bprofessional\s+summary\b/i,
  /\bcareer\s+(objective|summary|profile)\b/i,
  /\bcertifications?\b/i,
  /\bqualifications?\b/i,
  /\bprofessional\s+profile\b/i,
];

// Negative Indicators - Documents that should NOT be classified as CVs
const NEGATIVE_INDICATORS = {
  proposal: [
    /\brequest\s+for\s+proposal\b/i,
    /\brfp\b/i,
    /\bscope\s+of\s+work\b/i,
    /\bdeliverables?\b/i,
    /\bproject\s+proposal\b/i,
    /\btechnical\s+proposal\b/i,
    /\bbid\s+submission\b/i,
    /\bquotation\b/i,
    /\bproposal\s+for\b/i,
    /\bvendor\s+response\b/i,
    /\bsolution\s+overview\b/i,
    /\bproposed\s+approach\b/i,
    /\bpricing\s+schedule\b/i,
    /\bstatement\s+of\s+work\b/i,
    /\bsow\b/i,
  ],
  contract: [
    /\bhereby\s+agree\b/i,
    /\bparty\s+of\s+the\s+(first|second)\b/i,
    /\beffective\s+date\b/i,
    /\btermination\s+clause\b/i,
    /\bterms\s+and\s+conditions\b/i,
    /\bcontractual\s+obligations?\b/i,
    /\bliability\s+clause\b/i,
    /\bindemnification\b/i,
    /\bwarranty\s+period\b/i,
    /\bservice\s+level\s+agreement\b/i,
    /\bsla\b/i,
    /\bnon-disclosure\b/i,
    /\bnda\b/i,
    /\bmaster\s+service\s+agreement\b/i,
  ],
  invoice: [
    /\binvoice\s*(number|no|#)?\b/i,
    /\bbill\s+to\b/i,
    /\bpayment\s+due\b/i,
    /\bamount\s+due\b/i,
    /\bsubtotal\b/i,
    /\btotal\s+amount\b/i,
    /\btax\s+amount\b/i,
    /\bvat\b/i,
    /\bqty\b/i,
    /\bunit\s+price\b/i,
    /\baccount\s+number\b/i,
    /\bremit\s+to\b/i,
    /\bpayable\b/i,
    /\bpurchase\s+order\b/i,
  ],
  report: [
    /\bexecutive\s+summary\b/i,
    /\bkey\s+findings\b/i,
    /\brecommendations?\b/i,
    /\banalysis\s+report\b/i,
    /\bquarterly\s+report\b/i,
    /\bannual\s+report\b/i,
    /\baudit\s+report\b/i,
    /\bfinancial\s+statement\b/i,
    /\bmarket\s+analysis\b/i,
    /\brisk\s+assessment\b/i,
  ],
  letter: [
    /\bdear\s+(sir|madam|hiring|recruiter|manager|team)\b/i,
    /\bi\s+am\s+writing\s+to\b/i,
    /\bplease\s+find\s+(attached|enclosed)\b/i,
    /\bthank\s+you\s+for\s+(your\s+)?(time|consideration)\b/i,
    /\bi\s+would\s+like\s+to\s+apply\b/i,
    /\bsincerely\b/i,
    /\bbest\s+regards\b/i,
    /\byours\s+(faithfully|truly)\b/i,
  ],
  recommendation: [
    /\bi\s+(highly\s+)?recommend\b/i,
    /\bit\s+is\s+my\s+pleasure\b/i,
    /\bi\s+have\s+(known|worked\s+with)\b/i,
    /\bworked\s+(with|under)\s+\w+\s+for\b/i,
    /\bstrong\s+candidate\b/i,
    /\bletter\s+of\s+recommendation\b/i,
    /\breference\s+letter\b/i,
  ],
  appreciation: [
    /\bappreciation\s+letter\b/i,
    /\bletter\s+of\s+appreciation\b/i,
    /\bcertificate\s+of\s+(appreciation|recognition|achievement|completion|participation|excellence|merit)\b/i,
    /\brecognition\s+letter\b/i,
    /\bcommendation\s+letter\b/i,
    /\bletter\s+of\s+commendation\b/i,
    /\bservice\s+recognition\b/i,
    /\baward\s+(letter|certificate)\b/i,
    /\bachievement\s+award\b/i,
    /\bemployee\s+of\s+the\s+(month|year|quarter)\b/i,
    /\bthank\s+you\s+(letter|note)\b/i,
    /\bin\s+recognition\s+of\b/i,
    /\bfor\s+(your|their|his|her)\s+(outstanding|excellent|exceptional|dedicated|distinguished|exemplary)\s+(service|contribution|performance|work|efforts)\b/i,
    /\bwe\s+(would\s+like\s+to|wish\s+to)\s+(appreciate|recognize|acknowledge|thank)\b/i,
    /\bpresented\s+to\b/i,
    /\bthis\s+is\s+to\s+(certify|acknowledge|recognize)\b/i,
    /\bwith\s+gratitude\b/i,
    /\bwith\s+sincere\s+appreciation\b/i,
  ],
};

// Contact patterns
const EMAIL_PATTERN = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const PHONE_PATTERNS = [
  /\+?\d{1,3}[-.\s]?\(?\d{2,4}\)?[-.\s]?\d{3,4}[-.\s]?\d{3,4}/g,
  /\(\d{3}\)\s*\d{3}[-.\s]?\d{4}/g,
];
const LINKEDIN_PATTERN = /(?:https?:\/\/)?(?:www\.)?linkedin\.com\/in\/[\w-]+/gi;
const GITHUB_PATTERN = /(?:https?:\/\/)?(?:www\.)?github\.com\/[\w-]+/gi;
const PORTFOLIO_PATTERN = /(?:https?:\/\/)[\w.-]+\.(?:com|io|dev|me|co|net|org)(?:\/[\w.-]*)?/gi;

// Date patterns
const DATE_PATTERNS = {
  monthYear: /(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)[,.\s]+\d{4}/gi,
  yearOnly: /\b(19|20)\d{2}\b/g,
  present: /\b(present|current|ongoing|now|till\s+date|to\s+date)\b/i,
  range: /(\d{1,2}\/\d{4}|\d{4})\s*[-–—to]+\s*(\d{1,2}\/\d{4}|\d{4}|present|current|ongoing|now)/gi,
};

// Job title patterns
const JOB_TITLE_PATTERNS = [
  /\b(senior|junior|lead|head|chief|principal|staff|associate|assistant)?\s*(software|frontend|backend|full[-\s]?stack|devops|data|ml|ai|cloud|security|mobile|web|qa|test|ux|ui|product|project|program|technical|solutions?|systems?)?\s*(engineer|developer|architect|analyst|scientist|manager|director|consultant|specialist|coordinator|administrator|designer|lead|owner|head|officer|executive)\b/gi,
  /\b(ceo|cto|cfo|coo|cio|cmo|vp|svp|evp|avp|president|vice\s+president|manager|director|supervisor|coordinator|team\s+lead)\b/gi,
  /\b(intern|trainee|apprentice|fellow|contractor|freelancer|consultant)\b/gi,
];

// Degree patterns
const DEGREE_PATTERNS = [
  /\b(bachelor'?s?|master'?s?|doctor(?:ate)?|ph\.?d\.?|mba|m\.?s\.?|b\.?s\.?|b\.?a\.?|m\.?a\.?|b\.?e\.?|m\.?e\.?|b\.?tech|m\.?tech|associate'?s?|diploma|certificate)\b/gi,
  /\b(of\s+)?(science|arts|engineering|business|administration|commerce|law|medicine|technology|computer\s+science|information\s+technology)\b/gi,
];

// Institution patterns
const INSTITUTION_PATTERNS = [
  /\buniversity\b/i,
  /\bcollege\b/i,
  /\binstitute\b/i,
  /\bschool\b/i,
  /\bacademy\b/i,
  /\bpolytechnic\b/i,
];

// Skills - common technical skills to scan for
const TECH_SKILLS = [
  // Programming Languages
  'JavaScript', 'TypeScript', 'Python', 'Java', 'C++', 'C#', 'Go', 'Rust', 'Ruby', 'PHP', 'Swift', 'Kotlin', 'Scala', 'R', 'MATLAB', 'Perl', 'Shell', 'Bash', 'PowerShell', 'SQL', 'HTML', 'CSS', 'Sass', 'Less',
  // Frameworks & Libraries
  'React', 'Angular', 'Vue', 'Next.js', 'Nuxt.js', 'Node.js', 'Express', 'NestJS', 'Django', 'Flask', 'FastAPI', 'Spring', 'Spring Boot', 'Laravel', 'Rails', 'Ruby on Rails', 'ASP.NET', '.NET', 'jQuery', 'Bootstrap', 'Tailwind', 'Material UI', 'Redux', 'MobX', 'GraphQL', 'REST', 'gRPC',
  // Databases
  'MySQL', 'PostgreSQL', 'MongoDB', 'Redis', 'Elasticsearch', 'DynamoDB', 'Firebase', 'Cassandra', 'Oracle', 'SQL Server', 'SQLite', 'MariaDB', 'Neo4j', 'CouchDB',
  // Cloud & DevOps
  'AWS', 'Azure', 'GCP', 'Google Cloud', 'Docker', 'Kubernetes', 'Terraform', 'Ansible', 'Jenkins', 'CI/CD', 'GitHub Actions', 'GitLab CI', 'CircleCI', 'Travis CI', 'Heroku', 'Vercel', 'Netlify', 'DigitalOcean', 'Linux', 'Ubuntu', 'CentOS', 'Nginx', 'Apache',
  // Tools & Platforms
  'Git', 'GitHub', 'GitLab', 'Bitbucket', 'Jira', 'Confluence', 'Trello', 'Asana', 'Slack', 'Figma', 'Sketch', 'Adobe XD', 'Photoshop', 'Illustrator', 'VS Code', 'IntelliJ', 'Eclipse', 'Postman', 'Swagger', 'Webpack', 'Vite', 'npm', 'yarn', 'pnpm',
  // AI/ML
  'TensorFlow', 'PyTorch', 'Keras', 'scikit-learn', 'OpenCV', 'NLP', 'Machine Learning', 'Deep Learning', 'Neural Networks', 'Computer Vision', 'Data Science', 'Pandas', 'NumPy', 'Jupyter',
  // Mobile
  'React Native', 'Flutter', 'iOS', 'Android', 'Xcode', 'Android Studio', 'SwiftUI', 'Jetpack Compose',
  // Testing
  'Jest', 'Mocha', 'Chai', 'Cypress', 'Selenium', 'Playwright', 'JUnit', 'pytest', 'RSpec', 'TestNG',
  // Methodologies
  'Agile', 'Scrum', 'Kanban', 'DevOps', 'TDD', 'BDD', 'CI/CD', 'Microservices', 'REST API', 'API Design',
];

// ============================================================================
// CV VALIDATION (STRICT)
// ============================================================================

/**
 * Strict CV validation using regex patterns
 * Rejects proposals, contracts, invoices, and other non-CV documents
 */
export function validateCVContent(text: string): CVValidationResult {
  const normalizedText = text.toLowerCase();
  const textLength = text.trim().length;

  // Initialize details
  const details = {
    hasEmail: false,
    hasPhone: false,
    hasWorkExperience: false,
    hasEducation: false,
    hasSkills: false,
    hasCVSectionHeaders: false,
    hasNegativeIndicators: false,
    negativeIndicatorType: undefined as string | undefined,
    textLength,
    cvScore: 0,
  };

  // Check for empty or too short content
  if (textLength < 200) {
    return {
      isValid: false,
      confidence: 'high',
      detectedType: 'other',
      message: "The document appears to be empty or too short to be a CV.",
      details,
    };
  }

  // Check for NEGATIVE INDICATORS first (these override everything)
  // Strong negative patterns - single match is enough to reject
  const strongNegativePatterns = [
    // Explicit document type declarations
    { pattern: /\bappreciation\s+letter\b/i, type: 'appreciation' },
    { pattern: /\bletter\s+of\s+appreciation\b/i, type: 'appreciation' },
    { pattern: /\bcertificate\s+of\s+(appreciation|recognition|achievement|completion|participation|excellence|merit)\b/i, type: 'appreciation' },
    { pattern: /\bsubject:\s*appreciation\b/i, type: 'appreciation' },
    { pattern: /\bletter\s+of\s+recommendation\b/i, type: 'recommendation' },
    { pattern: /\breference\s+letter\b/i, type: 'recommendation' },
    { pattern: /\binvoice\s*(number|no|#)/i, type: 'invoice' },
    { pattern: /\bbill\s+to\b/i, type: 'invoice' },
    { pattern: /\brequest\s+for\s+proposal\b/i, type: 'proposal' },
    { pattern: /\bstatement\s+of\s+work\b/i, type: 'proposal' },
    { pattern: /\bservice\s+level\s+agreement\b/i, type: 'contract' },
  ];

  for (const { pattern, type } of strongNegativePatterns) {
    if (pattern.test(normalizedText)) {
      details.hasNegativeIndicators = true;
      details.negativeIndicatorType = type;

      const typeLabels: Record<string, string> = {
        proposal: 'a proposal or RFP document',
        contract: 'a contract or agreement',
        invoice: 'an invoice or billing document',
        report: 'a report or analysis document',
        letter: 'a cover letter',
        recommendation: 'a recommendation letter',
        appreciation: 'an appreciation letter or certificate',
      };

      return {
        isValid: false,
        confidence: 'high',
        detectedType: type as CVValidationResult['detectedType'],
        message: `This document appears to be ${typeLabels[type] || type}. Please upload your CV/resume containing your work experience, education, and skills.`,
        details,
      };
    }
  }

  // Regular negative patterns - need 2+ matches to reject
  for (const [docType, patterns] of Object.entries(NEGATIVE_INDICATORS)) {
    let matchCount = 0;
    for (const pattern of patterns) {
      if (pattern.test(normalizedText)) {
        matchCount++;
      }
    }
    // If we have 2+ matches for a negative type, reject
    if (matchCount >= 2) {
      details.hasNegativeIndicators = true;
      details.negativeIndicatorType = docType;

      const typeLabels: Record<string, string> = {
        proposal: 'a proposal or RFP document',
        contract: 'a contract or agreement',
        invoice: 'an invoice or billing document',
        report: 'a report or analysis document',
        letter: 'a cover letter',
        recommendation: 'a recommendation letter',
        appreciation: 'an appreciation letter or certificate',
      };

      return {
        isValid: false,
        confidence: 'high',
        detectedType: docType as CVValidationResult['detectedType'],
        message: `This document appears to be ${typeLabels[docType] || docType}. Please upload your CV/resume containing your work experience, education, and skills.`,
        details,
      };
    }
  }

  // Check for CV section headers
  let cvSectionHeaderCount = 0;
  for (const pattern of CV_SECTION_HEADERS) {
    if (pattern.test(normalizedText)) {
      cvSectionHeaderCount++;
    }
  }
  details.hasCVSectionHeaders = cvSectionHeaderCount >= 1;

  // Check for positive CV indicators
  details.hasEmail = EMAIL_PATTERN.test(text);
  details.hasPhone = PHONE_PATTERNS.some(p => p.test(text));

  // Work experience indicators
  const hasExperienceSection = /\b(experience|employment|work\s*history|career)\b/i.test(normalizedText);
  const hasJobTitles = JOB_TITLE_PATTERNS.some(p => p.test(text));
  const hasCompanyMentions = /\b(worked\s+at|employed\s+(at|by)|company|corporation|inc\.|ltd\.|llc)\b/i.test(normalizedText);
  details.hasWorkExperience = hasExperienceSection || (hasJobTitles && hasCompanyMentions);

  // Education indicators
  const hasEducationSection = /\b(education|academic|university|college|degree|bachelor|master)\b/i.test(normalizedText);
  const hasInstitutions = INSTITUTION_PATTERNS.some(p => p.test(normalizedText));
  const hasDegrees = DEGREE_PATTERNS.some(p => p.test(text));
  details.hasEducation = hasEducationSection || (hasInstitutions && hasDegrees);

  // Skills indicators
  const hasSkillsSection = /\b(skills?|proficienc|technologies|expertise|competenc)\b/i.test(normalizedText);
  const hasTechSkills = TECH_SKILLS.some(skill =>
    new RegExp(`\\b${skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(text)
  );
  details.hasSkills = hasSkillsSection || hasTechSkills;

  // Calculate CV score
  let cvScore = 0;
  if (details.hasEmail) cvScore += 2;
  if (details.hasPhone) cvScore += 1;
  if (details.hasWorkExperience) cvScore += 3;
  if (details.hasEducation) cvScore += 2;
  if (details.hasSkills) cvScore += 2;
  if (details.hasCVSectionHeaders) cvScore += 3;

  // Bonus for multiple date ranges (CVs have many dates)
  const dateMatches = (text.match(DATE_PATTERNS.monthYear) || []).length;
  if (dateMatches >= 3) cvScore += 2;

  details.cvScore = cvScore;

  // Validation logic - STRICT
  // Must have: CV section headers + (work experience OR education) + contact info
  const hasContactInfo = details.hasEmail || details.hasPhone;
  const hasProfessionalContent = details.hasWorkExperience || details.hasEducation;

  if (details.hasCVSectionHeaders && hasProfessionalContent && hasContactInfo && cvScore >= 7) {
    return {
      isValid: true,
      confidence: cvScore >= 10 ? 'high' : 'medium',
      detectedType: 'cv',
      details,
    };
  }

  if (details.hasCVSectionHeaders && hasProfessionalContent && cvScore >= 5) {
    return {
      isValid: true,
      confidence: 'low',
      detectedType: 'cv',
      message: "Document recognized as CV, though some typical elements may be missing.",
      details,
    };
  }

  // Not enough CV indicators
  return {
    isValid: false,
    confidence: 'medium',
    detectedType: 'other',
    message: "We couldn't identify this as a CV/resume. Please upload a document containing your work experience, education, skills, and contact information with clear section headers.",
    details,
  };
}

// ============================================================================
// SECTION DETECTION
// ============================================================================

interface TextSection {
  name: string;
  startIndex: number;
  endIndex: number;
  content: string;
}

/**
 * Section header patterns for flexible matching
 * These patterns can appear anywhere in text, not just as complete lines
 */
const SECTION_MARKERS: { pattern: RegExp; name: string }[] = [
  // Experience section - match variations
  { pattern: /\b(PROFESSIONAL\s+EXPERIENCE|WORK\s+EXPERIENCE|EXPERIENCE|EMPLOYMENT\s+HISTORY|WORK\s+HISTORY|CAREER\s+HISTORY)\b/i, name: 'experience' },
  // Education section
  { pattern: /\b(EDUCATION|ACADEMIC\s+BACKGROUND|ACADEMIC\s+QUALIFICATIONS|EDUCATIONAL\s+BACKGROUND)\b/i, name: 'education' },
  // Skills section
  { pattern: /\b(TECHNICAL\s+SKILLS|SKILLS|CORE\s+COMPETENCIES|KEY\s+SKILLS|EXPERTISE)\b/i, name: 'skills' },
  // Summary section
  { pattern: /\b(PROFESSIONAL\s+SUMMARY|SUMMARY|CAREER\s+SUMMARY|PROFILE|CAREER\s+OBJECTIVE|OBJECTIVE|ABOUT\s+ME)\b/i, name: 'summary' },
  // Certifications section
  { pattern: /\b(CERTIFICATIONS?|LICENSES?\s+(&|AND)\s+CERTIFICATIONS?|CREDENTIALS?|PROFESSIONAL\s+CERTIFICATIONS?)\b/i, name: 'certifications' },
  // Projects section
  { pattern: /\b(PROJECTS?|KEY\s+PROJECTS?|PERSONAL\s+PROJECTS?|PROJECT\s+EXPERIENCE)\b/i, name: 'projects' },
  // Miscellaneous sections
  { pattern: /\b(LANGUAGES?|LANGUAGE\s+PROFICIENCY)\b/i, name: 'languages' },
  { pattern: /\b(VOLUNTEER(?:ING)?|COMMUNITY\s+SERVICE)\b/i, name: 'volunteering' },
  { pattern: /\b(AWARDS?|HONORS?|ACHIEVEMENTS?|RECOGNITIONS?)\b/i, name: 'awards' },
  { pattern: /\b(PUBLICATIONS?|PAPERS?|RESEARCH)\b/i, name: 'publications' },
  { pattern: /\b(INTERESTS?|HOBBIES?|ACTIVITIES?|EXTRACURRICULAR)\b/i, name: 'interests' },
  { pattern: /\b(REFERENCES?)\b/i, name: 'references' },
];

/**
 * Detect and extract sections from CV text using flexible pattern matching
 * This approach finds section headers anywhere in text, not requiring them to be on separate lines
 */
function detectSections(text: string): TextSection[] {
  const sections: TextSection[] = [];
  const foundSections: { name: string; startIndex: number; headerEnd: number }[] = [];

  // Find all section markers in the text
  for (const { pattern, name } of SECTION_MARKERS) {
    // Reset regex lastIndex
    const regex = new RegExp(pattern.source, 'gi');
    let match;

    while ((match = regex.exec(text)) !== null) {
      // Check if this is likely a section header (not just a word in a sentence)
      // Section headers are usually:
      // 1. At the start of a line or after newline
      // 2. Or preceded by significant whitespace
      // 3. Or in ALL CAPS
      const precedingChar = match.index > 0 ? text[match.index - 1] ?? '\n' : '\n';
      const isStartOfLine = precedingChar === '\n' || match.index === 0;
      const isAllCaps = match[0] === match[0].toUpperCase();
      const hasSpaceBefore = /\s/.test(precedingChar);

      // Look at what comes after - section headers are usually followed by newline or content
      const followingText = text.substring(match.index + match[0].length, match.index + match[0].length + 50);
      const hasContentAfter = followingText.trim().length > 0;

      if ((isStartOfLine || isAllCaps || hasSpaceBefore) && hasContentAfter) {
        // Avoid duplicate section markers (keep the first occurrence)
        const existingSection = foundSections.find(s => s.name === name);
        if (!existingSection) {
          foundSections.push({
            name,
            startIndex: match.index,
            headerEnd: match.index + match[0].length,
          });
        }
      }
    }
  }

  // Sort sections by their position in the text
  foundSections.sort((a, b) => a.startIndex - b.startIndex);

  // Extract content for each section
  for (let i = 0; i < foundSections.length; i++) {
    const current = foundSections[i]!;
    const next = foundSections[i + 1];

    const endIndex = next ? next.startIndex : text.length;
    const content = text.substring(current.headerEnd, endIndex).trim();

    sections.push({
      name: current.name,
      startIndex: current.headerEnd,
      endIndex,
      content,
    });
  }

  return sections;
}

// ============================================================================
// CONTACT EXTRACTION
// ============================================================================

interface ContactInfo {
  email?: string;
  phone?: string;
  location?: string;
  linkedinUrl?: string;
  portfolioUrl?: string;
}

/**
 * Extract contact information from text
 */
function extractContactInfo(text: string): ContactInfo {
  const contact: ContactInfo = {};

  // Email
  const emailMatch = text.match(EMAIL_PATTERN);
  if (emailMatch) {
    contact.email = emailMatch[0].toLowerCase();
  }

  // Phone - get the first valid phone number
  for (const pattern of PHONE_PATTERNS) {
    const match = text.match(pattern);
    if (match) {
      contact.phone = match[0].replace(/\s+/g, ' ').trim();
      break;
    }
  }

  // LinkedIn
  const linkedinMatch = text.match(LINKEDIN_PATTERN);
  if (linkedinMatch) {
    let url = linkedinMatch[0];
    if (!url.startsWith('http')) {
      url = 'https://' + url;
    }
    contact.linkedinUrl = url;
  }

  // GitHub/Portfolio
  const githubMatch = text.match(GITHUB_PATTERN);
  if (githubMatch) {
    let url = githubMatch[0];
    if (!url.startsWith('http')) {
      url = 'https://' + url;
    }
    contact.portfolioUrl = url;
  } else {
    // Try other portfolio URLs
    const portfolioMatch = text.match(PORTFOLIO_PATTERN);
    if (portfolioMatch) {
      // Filter out common non-portfolio URLs
      const filtered = portfolioMatch.filter(url =>
        !url.includes('linkedin.com') &&
        !url.includes('facebook.com') &&
        !url.includes('twitter.com') &&
        !url.includes('instagram.com')
      );
      if (filtered.length > 0) {
        contact.portfolioUrl = filtered[0];
      }
    }
  }

  // Location - look for "City, Country" or "City, State" patterns
  const locationPatterns = [
    /([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*),\s*([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*)/,
    /(?:location|address|based\s+in)[:\s]+([^\n]+)/i,
  ];
  for (const pattern of locationPatterns) {
    const match = text.match(pattern);
    if (match) {
      contact.location = match[1] ? (match[2] ? `${match[1]}, ${match[2]}` : match[1]) : match[0];
      contact.location = contact.location.trim();
      break;
    }
  }

  return contact;
}

// ============================================================================
// NAME EXTRACTION
// ============================================================================

/**
 * Extract candidate name from CV
 * Strategy: Name is usually in first few lines, 2-4 words, capitalized
 */
function extractName(text: string, email?: string): string {
  const lines = text.split('\n').slice(0, 15); // Look in first 15 lines

  // Strategy 1: Look for name near email
  if (email) {
    const emailIndex = text.indexOf(email);
    if (emailIndex > 0) {
      const textBeforeEmail = text.substring(0, emailIndex);
      const linesBeforeEmail = textBeforeEmail.split('\n').slice(-5);

      for (const line of linesBeforeEmail.reverse()) {
        const cleaned = line.trim();
        if (isLikelyName(cleaned)) {
          return cleaned;
        }
      }
    }
  }

  // Strategy 2: First prominent line that looks like a name
  for (const line of lines) {
    const cleaned = line.trim();
    if (isLikelyName(cleaned)) {
      return cleaned;
    }
  }

  return 'Unknown';
}

function isLikelyName(text: string): boolean {
  // Skip if empty or too long
  if (!text || text.length > 50) return false;

  // Skip if it looks like a section header
  const sectionKeywords = /^(experience|education|skills|summary|profile|contact|objective|certifications|projects|about)/i;
  if (sectionKeywords.test(text)) return false;

  // Skip if it contains special characters (except hyphens and apostrophes)
  if (/[@#$%^&*()+=\[\]{}|\\<>\/]/.test(text)) return false;

  // Skip if it's a job title
  if (JOB_TITLE_PATTERNS.some(p => p.test(text))) return false;

  // Should be 2-5 words, each starting with capital letter
  const words = text.split(/\s+/);
  if (words.length < 2 || words.length > 5) return false;

  // Most words should start with capital letter
  const capitalizedWords = words.filter(w => /^[A-Z]/.test(w));
  if (capitalizedWords.length < words.length * 0.5) return false;

  return true;
}

// ============================================================================
// EXPERIENCE EXTRACTION
// ============================================================================

// Date range pattern used inline in extractExperience

/**
 * Extract work experience entries from experience section
 * Handles both well-formatted and merged/concatenated text from PDF extraction
 */
function extractExperience(text: string): ExperienceEntry[] {
  const entries: ExperienceEntry[] = [];

  // Strategy: Find all date ranges first, then work backwards to find associated job info
  const dateMatches: { match: string; index: number }[] = [];
  const dateRegex = /(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{4}\s*[-–—]\s*(?:(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{4}|Present|Current|Now|Ongoing)/gi;

  let match;
  while ((match = dateRegex.exec(text)) !== null) {
    dateMatches.push({ match: match[0], index: match.index });
  }

  if (dateMatches.length === 0) {
    // Fallback: try to find entries by job title patterns
    return extractExperienceByTitles(text);
  }

  // For each date range, extract the surrounding context as an entry
  for (let i = 0; i < dateMatches.length; i++) {
    const dateInfo = dateMatches[i]!;
    const nextDateInfo = dateMatches[i + 1];

    // Get text before this date (for title/company) and after (for description)
    const prev = dateMatches[i - 1];
    const startOfEntry = i === 0 || !prev ? 0 : prev.index + prev.match.length;
    const textBeforeDate = text.substring(startOfEntry, dateInfo.index);

    // End of this entry is either the start of the next entry or end of section
    const endOfEntry = nextDateInfo ? nextDateInfo.index : text.length;
    const textAfterDate = text.substring(dateInfo.index + dateInfo.match.length, endOfEntry);

    const entry = parseExperienceFromContext(textBeforeDate, dateInfo.match, textAfterDate);
    if (entry && (entry.title || entry.company)) {
      entries.push(entry);
    }
  }

  return entries;
}

/**
 * Fallback: Extract experience entries by finding job titles
 */
function extractExperienceByTitles(text: string): ExperienceEntry[] {
  const entries: ExperienceEntry[] = [];

  // Try to split by common patterns
  // Look for patterns like "Job Title at Company" or "Job Title | Company"
  const titleCompanyPattern = /\b((?:Senior|Junior|Lead|Head|Chief|Principal|Staff|Associate|Assistant)?\s*(?:Software|Frontend|Backend|Full[-\s]?Stack|DevOps|Data|ML|AI|Cloud|Security|Mobile|Web|QA|Test|UX|UI|Product|Project|Program|Technical|Solutions?|Systems?)?\s*(?:Engineer|Developer|Architect|Analyst|Scientist|Manager|Director|Consultant|Specialist|Designer|Lead|Intern))\b/gi;

  let match;
  const titleMatches: { title: string; index: number }[] = [];

  while ((match = titleCompanyPattern.exec(text)) !== null) {
    titleMatches.push({ title: match[0].trim(), index: match.index });
  }

  // Group nearby titles into entries
  for (let i = 0; i < titleMatches.length; i++) {
    const titleInfo = titleMatches[i]!;
    const nextTitle = titleMatches[i + 1];

    const endIndex = nextTitle ? nextTitle.index : text.length;
    const entryText = text.substring(titleInfo.index, endIndex);

    const entry: ExperienceEntry = {
      title: titleInfo.title,
      company: extractCompanyFromText(entryText),
      isCurrent: /present|current|now|ongoing/i.test(entryText),
      achievements: extractBulletPoints(entryText),
      skills: extractSkillsFromText(entryText),
    };

    // Extract dates from this entry's text
    const dates = extractDatesFromText(entryText);
    if (dates.start) entry.startDate = dates.start;
    if (dates.end) entry.endDate = dates.end;

    // Extract location
    const location = extractLocationFromText(entryText);
    if (location) entry.location = location;

    if (entry.title) {
      entries.push(entry);
    }
  }

  return entries;
}

/**
 * Parse experience entry from context around a date range
 */
function parseExperienceFromContext(
  textBefore: string,
  dateRange: string,
  textAfter: string
): ExperienceEntry | null {
  // Parse the date range
  const dateParts = dateRange.split(/\s*[-–—]\s*/);
  const startDate = dateParts[0]?.trim();
  const endDate = dateParts[1]?.trim();
  const isCurrent = /present|current|now|ongoing/i.test(endDate || '');

  // Extract title and company from text before date
  // Common patterns:
  // "Applied AI Engineer SecureMax Technologies | Riyadh, Saudi Arabia |"
  // "Software Engineer at Google"
  // "Senior Developer\nAcme Corp"

  const { title, company, location } = parseJobHeader(textBefore);

  // Extract bullet points/achievements from text after date
  const achievements = extractBulletPoints(textAfter);

  // Get description (non-bullet text)
  const description = extractDescriptionText(textAfter);

  // Extract skills mentioned
  const skills = extractSkillsFromText(textBefore + ' ' + textAfter);

  return {
    title: title || '',
    company: company || '',
    location,
    startDate,
    endDate: isCurrent ? 'Present' : endDate,
    isCurrent,
    description,
    achievements,
    skills,
  };
}

/**
 * Parse job title, company, and location from header text
 * Handles formats like:
 * - "Applied AI Engineer SecureMax Technologies | Riyadh, Saudi Arabia"
 * - "Software Engineer at Google, Mountain View, CA"
 * - "Senior Developer | Acme Corp | New York"
 */
function parseJobHeader(text: string): { title: string; company: string; location?: string } {
  // Clean up the text
  const cleaned = text.replace(/\s+/g, ' ').trim();

  // Try to split by common separators
  const parts = cleaned.split(/\s*[|•·]\s*/).filter(p => p.trim());

  let title = '';
  let company = '';
  let location: string | undefined;

  // Job title patterns
  const titlePatterns = [
    /\b((?:Senior|Junior|Lead|Head|Chief|Principal|Staff|Associate|Assistant|Applied|Full[-\s]?Stack)?\s*(?:Software|Frontend|Backend|DevOps|Data|ML|AI|Cloud|Security|Mobile|Web|QA|Test|UX|UI|Product|Project|Program|Technical|Solutions?|Systems?|Computer)?\s*(?:Engineer|Developer|Architect|Analyst|Scientist|Manager|Director|Consultant|Specialist|Designer|Lead|Intern|Trainee))\b/i,
    /\b(CEO|CTO|CFO|COO|CIO|CMO|VP|SVP|EVP|President|Founder|Co-Founder)\b/i,
  ];

  // Company indicators
  const companyIndicators = /\b(Inc\.|Ltd\.|LLC|Corp\.?|Corporation|Company|Co\.|Group|Technologies|Solutions|Consulting|Services|Labs?|Studios?|Systems|Software|Digital|Media|Networks?|Tech)\b/i;

  // Location pattern (City, Country/State)
  const locationPattern = /([A-Z][a-zA-Z\s]+),\s*([A-Z][a-zA-Z\s]+)/;

  for (const part of parts) {
    const trimmed = part.trim();

    // Check if it's a location
    const locMatch = trimmed.match(locationPattern);
    if (locMatch && !location) {
      // Verify it looks like a location (not a name)
      const potentialLoc = `${locMatch[1]}, ${locMatch[2]}`;
      if (potentialLoc.length < 50 && !/\b(engineer|developer|manager|analyst)\b/i.test(potentialLoc)) {
        location = potentialLoc;
        continue;
      }
    }

    // Check if it's a title
    if (!title) {
      for (const pattern of titlePatterns) {
        const match = trimmed.match(pattern);
        if (match) {
          title = match[0].trim();
          // If there's more text after the title, it might be the company
          const afterTitle = trimmed.substring(trimmed.indexOf(title) + title.length).trim();
          if (afterTitle && !company && companyIndicators.test(afterTitle)) {
            company = afterTitle.replace(/^[\s,|•·]+/, '').trim();
          }
          break;
        }
      }
    }

    // Check if it's a company
    if (!company && companyIndicators.test(trimmed)) {
      company = trimmed;
    }
  }

  // If we still don't have a company, look for it in the original text
  if (!company) {
    const companyMatch = cleaned.match(companyIndicators);
    if (companyMatch) {
      // Get the company name (words before and including the indicator)
      const idx = cleaned.indexOf(companyMatch[0]);
      const beforeIndicator = cleaned.substring(0, idx + companyMatch[0].length);
      const words = beforeIndicator.split(/\s+/);
      // Take last 1-4 words as company name
      company = words.slice(-4).join(' ');
    }
  }

  return { title, company, location };
}

/**
 * Extract bullet points from text
 */
function extractBulletPoints(text: string): string[] {
  const bullets: string[] = [];

  // Match bullet points (•, -, *, etc.)
  const bulletPattern = /[•\-\*►○◦▪→]\s*([^\n•\-\*►○◦▪→]+)/g;
  let match;

  while ((match = bulletPattern.exec(text)) !== null) {
    const bullet = (match[1] ?? '').trim();
    if (bullet.length > 10 && bullet.length < 500) {
      bullets.push(bullet);
    }
  }

  return bullets;
}

/**
 * Extract description text (non-bullet content)
 */
function extractDescriptionText(text: string): string | undefined {
  // Remove bullet points
  const withoutBullets = text.replace(/[•\-\*►○◦▪→]\s*[^\n]+/g, '').trim();

  // Get first paragraph-like content
  const paragraphs = withoutBullets.split(/\n\s*\n/).filter(p => p.trim().length > 20);

  return paragraphs[0]?.trim() || undefined;
}

/**
 * Extract company name from text
 */
function extractCompanyFromText(text: string): string {
  const companyIndicators = /\b([A-Z][A-Za-z\s&]+\s*(?:Inc\.|Ltd\.|LLC|Corp\.?|Corporation|Company|Co\.|Group|Technologies|Solutions|Consulting|Services|Labs?|Studios?|Systems|Software|Digital|Media|Networks?|Tech))\b/;
  const match = text.match(companyIndicators);
  return match?.[1] ? match[1].trim() : '';
}

/**
 * Extract dates from text
 */
function extractDatesFromText(text: string): { start?: string; end?: string } {
  const monthYearPattern = /(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{4}/gi;
  const matches = text.match(monthYearPattern);

  if (matches && matches.length >= 2) {
    return { start: matches[0], end: matches[1] };
  } else if (matches && matches.length === 1) {
    if (/present|current|now|ongoing/i.test(text)) {
      return { start: matches[0], end: 'Present' };
    }
    return { end: matches[0] };
  }

  return {};
}

/**
 * Extract location from text
 */
function extractLocationFromText(text: string): string | undefined {
  const locationPattern = /([A-Z][a-zA-Z\s]+),\s*([A-Z][a-zA-Z\s]+)(?:\s*[|•·]|$)/;
  const match = text.match(locationPattern);
  if (match?.[1] && match[2]) {
    const loc = `${match[1].trim()}, ${match[2].trim()}`;
    // Verify it's not too long (probably not a location)
    if (loc.length < 50) {
      return loc;
    }
  }
  return undefined;
}

/**
 * Extract skills from text
 */
function extractSkillsFromText(text: string): string[] {
  const skills: string[] = [];
  for (const skill of TECH_SKILLS) {
    const pattern = new RegExp(`\\b${skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    if (pattern.test(text)) {
      skills.push(skill);
    }
  }
  return skills;
}

// Legacy functions removed — extractExperience handles splitting internally

// ============================================================================
// EDUCATION EXTRACTION
// ============================================================================

/**
 * Extract education entries from education section
 * Handles merged text from PDF extraction
 */
function extractEducation(text: string): EducationEntry[] {
  const entries: EducationEntry[] = [];

  // Strategy: Find institutions and degrees, then group them
  // Common patterns:
  // "Bachelor of Computer Engineering American University of Sharjah | Sharjah, UAE | 2021 - 2025"
  // "University of X, B.S. in Computer Science, 2020"

  // First, try to find by year ranges (e.g., "2021 - 2025")
  const yearRangePattern = /\b(19|20)\d{2}\s*[-–—]\s*(19|20)\d{2}\b/g;
  const yearMatches: { match: string; index: number }[] = [];

  let match;
  while ((match = yearRangePattern.exec(text)) !== null) {
    yearMatches.push({ match: match[0], index: match.index });
  }

  if (yearMatches.length > 0) {
    // For each year range, try to extract education info
    for (let i = 0; i < yearMatches.length; i++) {
      const yearInfo = yearMatches[i]!;
      const prev = yearMatches[i - 1];
      const startIndex = i === 0 || !prev ? 0 : prev.index + prev.match.length;
      const textBeforeYear = text.substring(startIndex, yearInfo.index);

      const entry = parseEducationFromContext(textBeforeYear, yearInfo.match);
      if (entry && entry.institution) {
        entries.push(entry);
      }
    }
  }

  // If no entries found by year, try to find by institution patterns
  if (entries.length === 0) {
    const institutionMatches = findInstitutions(text);
    for (const inst of institutionMatches) {
      const entry = parseEducationFromInstitution(text, inst);
      if (entry && entry.institution) {
        entries.push(entry);
      }
    }
  }

  // Fallback: try original approach
  if (entries.length === 0) {
    const blocks = text.split(/\n\s*\n/);
    for (const block of blocks) {
      const entry = parseEducationBlock(block);
      if (entry && entry.institution) {
        entries.push(entry);
      }
    }
  }

  return entries;
}

/**
 * Find all institution mentions in text
 */
function findInstitutions(text: string): { name: string; index: number }[] {
  const results: { name: string; index: number }[] = [];

  // Pattern to find universities/colleges
  const institutionPattern = /\b([A-Z][A-Za-z\s]+\s*(?:University|College|Institute|School|Academy|Polytechnic)(?:\s+of\s+[A-Z][A-Za-z\s]+)?)\b/gi;

  let match;
  while ((match = institutionPattern.exec(text)) !== null) {
    results.push({ name: match[0].trim(), index: match.index });
  }

  return results;
}

/**
 * Parse education entry from context before a year range
 */
function parseEducationFromContext(textBefore: string, yearRange: string): EducationEntry | null {
  const years = yearRange.split(/\s*[-–—]\s*/);
  const startDate = years[0]?.trim();
  const endDate = years[1]?.trim();

  // Find institution
  let institution = '';
  const instMatch = textBefore.match(/\b([A-Z][A-Za-z\s]+\s*(?:University|College|Institute|School|Academy|Polytechnic)(?:\s+of\s+[A-Z][A-Za-z\s]+)?)\b/i);
  if (instMatch) {
    institution = instMatch[0].trim();
  }

  // Find degree
  let degree = '';
  let field = '';
  const degreePatterns = [
    /\b(Bachelor'?s?|Master'?s?|Doctor(?:ate)?|Ph\.?D\.?|MBA|M\.?S\.?|B\.?S\.?|B\.?A\.?|M\.?A\.?|B\.?E\.?|M\.?E\.?|B\.?Tech|M\.?Tech|Associate'?s?)\b/i,
    /\b(Bachelor|Master|Doctor)\s+of\s+([A-Za-z\s]+)/i,
  ];

  for (const pattern of degreePatterns) {
    const match = textBefore.match(pattern);
    if (match) {
      degree = match[0].trim();

      // Try to extract field
      const fieldMatch = textBefore.match(/(?:in|of)\s+([A-Z][A-Za-z\s]+?)(?:\s+[|•·]|\s+\d{4}|\s*$)/i);
      if (fieldMatch?.[1]) {
        field = fieldMatch[1].trim();
      }
      break;
    }
  }

  // Find grade/GPA
  let grade = '';
  const gradeMatch = textBefore.match(/(?:GPA|CGPA|Grade)[:\s]*(\d+\.?\d*)/i);
  if (gradeMatch) {
    grade = gradeMatch[0].trim();
  }

  // Find honors
  const honorMatch = textBefore.match(/\b(cum\s+laude|magna\s+cum\s+laude|summa\s+cum\s+laude|first\s+class|distinction|honors?|scholarship)\b/i);
  if (honorMatch && !grade) {
    grade = honorMatch[0].trim();
  }

  // Extract achievements
  const achievements = extractBulletPoints(textBefore);

  return {
    institution,
    degree,
    field,
    startDate,
    endDate,
    grade: grade || undefined,
    achievements,
  };
}

/**
 * Parse education from institution match
 */
function parseEducationFromInstitution(text: string, inst: { name: string; index: number }): EducationEntry | null {
  // Get surrounding context
  const contextStart = Math.max(0, inst.index - 100);
  const contextEnd = Math.min(text.length, inst.index + inst.name.length + 200);
  const context = text.substring(contextStart, contextEnd);

  return parseEducationFromContext(context, '');
}

function parseEducationBlock(block: string): EducationEntry | null {
  const lines = block.split('\n').map(l => l.trim()).filter(l => l);
  if (lines.length === 0) return null;

  const entry: EducationEntry = {
    institution: '',
    achievements: [],
  };

  // Find institution
  for (const line of lines) {
    if (INSTITUTION_PATTERNS.some(p => p.test(line))) {
      entry.institution = line.replace(/[-–—|•].*$/, '').trim();
      break;
    }
  }

  // Find degree and field
  for (const line of lines) {
    for (const pattern of DEGREE_PATTERNS) {
      const match = line.match(pattern);
      if (match) {
        if (!entry.degree) {
          entry.degree = match[0];
        }
        // Try to extract field
        const fieldMatch = line.match(/(?:in|of)\s+([A-Za-z\s]+)/i);
        if (fieldMatch?.[1] && !entry.field) {
          entry.field = fieldMatch[1].trim();
        }
        break;
      }
    }
  }

  // Find dates
  for (const line of lines) {
    const yearMatches = line.match(/\b(19|20)\d{2}\b/g);
    if (yearMatches && yearMatches.length >= 2) {
      entry.startDate = yearMatches[0];
      entry.endDate = yearMatches[1];
      break;
    } else if (yearMatches && yearMatches.length === 1) {
      entry.endDate = yearMatches[0];
    }
  }

  // Find grade/GPA
  for (const line of lines) {
    const gradeMatch = line.match(/(?:gpa|cgpa|grade|score)[:\s]*(\d+\.?\d*)/i);
    if (gradeMatch) {
      entry.grade = gradeMatch[0];
      break;
    }
    const honorMatch = line.match(/\b(cum\s+laude|magna\s+cum\s+laude|summa\s+cum\s+laude|first\s+class|distinction|honors?)\b/i);
    if (honorMatch) {
      entry.grade = honorMatch[0];
      break;
    }
  }

  // Extract achievements/honors
  for (const line of lines) {
    if (/^[•\-\*►○◦▪→]/.test(line)) {
      entry.achievements.push(line.replace(/^[•\-\*►○◦▪→]\s*/, '').trim());
    }
  }

  return entry;
}

// ============================================================================
// SKILLS EXTRACTION
// ============================================================================

/**
 * Extract skills from skills section and entire document
 */
function extractSkills(text: string, skillsSection?: string): string[] {
  const skills = new Set<string>();

  // From skills section - split by common delimiters
  if (skillsSection) {
    const skillTokens = skillsSection
      .split(/[,;•\-\*►○◦▪→|\n]/)
      .map(s => s.trim())
      .filter(s => s.length > 1 && s.length < 40);

    for (const token of skillTokens) {
      // Clean up the token
      const cleaned = token.replace(/^[:\s]+|[:\s]+$/g, '');
      if (cleaned && !cleaned.match(/^(and|or|the|a|an|in|of|for|with|on|at|to|by)$/i)) {
        skills.add(cleaned);
      }
    }
  }

  // Scan entire document for known tech skills
  for (const skill of TECH_SKILLS) {
    const pattern = new RegExp(`\\b${skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    if (pattern.test(text)) {
      skills.add(skill);
    }
  }

  return Array.from(skills);
}

// ============================================================================
// CERTIFICATIONS EXTRACTION
// ============================================================================

/**
 * Extract certifications from certifications section
 * Handles merged text from PDF extraction
 */
function extractCertifications(text: string): CertificationEntry[] {
  const entries: CertificationEntry[] = [];

  // Known certification provider patterns
  const certPatterns = [
    // AWS
    { pattern: /\b(AWS\s+(?:Certified\s+)?[A-Za-z\s-]+(?:Associate|Professional|Practitioner|Specialty)?)\b/gi, issuer: 'Amazon Web Services' },
    // Google
    { pattern: /\b(Google\s+(?:Cloud\s+)?(?:Certified\s+)?[A-Za-z\s-]+)\b/gi, issuer: 'Google' },
    // Microsoft/Azure
    { pattern: /\b((?:Microsoft|Azure)\s+(?:Certified\s+)?[A-Za-z\s-]+)\b/gi, issuer: 'Microsoft' },
    // Cisco
    { pattern: /\b((?:Cisco\s+)?(?:CCNA|CCNP|CCIE)[A-Za-z\s-]*)\b/gi, issuer: 'Cisco' },
    // CompTIA
    { pattern: /\b(CompTIA\s+[A-Za-z+]+)\b/gi, issuer: 'CompTIA' },
    // Scrum/Agile
    { pattern: /\b((?:Certified\s+)?(?:Scrum\s+(?:Master|Product\s+Owner)|PSM|PSPO|CSM|CSPO)[A-Za-z\s-]*)\b/gi, issuer: 'Scrum Alliance' },
    // PMP
    { pattern: /\b(PMP|Project\s+Management\s+Professional)\b/gi, issuer: 'PMI' },
    // Kubernetes
    { pattern: /\b((?:Certified\s+)?Kubernetes\s+[A-Za-z\s-]+(?:CKA|CKAD|CKS)?)\b/gi, issuer: 'CNCF' },
    // Generic certification patterns
    { pattern: /\b(Generative\s+AI\s+[A-Za-z\s]+)\b/gi, issuer: '' },
  ];

  // First, try to find certifications by known patterns
  for (const { pattern, issuer } of certPatterns) {
    let match;
    const regex = new RegExp(pattern.source, 'gi');

    while ((match = regex.exec(text)) !== null) {
      const certName = match[0].trim();

      // Check if we already have this certification
      const exists = entries.some(e =>
        e.name.toLowerCase().includes(certName.toLowerCase()) ||
        certName.toLowerCase().includes(e.name.toLowerCase())
      );

      if (!exists && certName.length > 5) {
        const entry: CertificationEntry = {
          name: certName,
          issuer: issuer || undefined,
        };

        // Try to find date near this certification mention
        const contextStart = Math.max(0, match.index - 50);
        const contextEnd = Math.min(text.length, match.index + certName.length + 100);
        const context = text.substring(contextStart, contextEnd);

        // Look for date
        const dateMatch = context.match(/(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{4}/i);
        if (dateMatch) {
          entry.issueDate = dateMatch[0];
        }

        // Look for issuer if not already set
        if (!entry.issuer) {
          const issuerMatch = context.match(/[|•·]\s*([A-Z][A-Za-z\s]+?)(?:\s*[|•·]|$)/);
          if (issuerMatch?.[1]) {
            entry.issuer = issuerMatch[1].trim();
          }
        }

        // Look for credential ID
        const credIdMatch = context.match(/(?:credential\s*(?:id)?|id)[:\s]*([A-Z0-9-]+)/i);
        if (credIdMatch) {
          entry.credentialId = credIdMatch[1];
        }

        // Look for URL
        const urlMatch = context.match(/https?:\/\/[^\s]+/);
        if (urlMatch) {
          entry.credentialUrl = urlMatch[0];
        }

        entries.push(entry);
      }
    }
  }

  // Fallback: split by common delimiters and look for certification keywords
  if (entries.length === 0) {
    const lines = text.split(/[|\n]/).map(l => l.trim()).filter(l => l);

    for (const line of lines) {
      // Check if this line contains certification keywords
      if (/\b(certified|certification|certificate|license)\b/i.test(line) ||
          /\b(AWS|Azure|Google|Cisco|CompTIA|Scrum|PMP|Kubernetes)\b/i.test(line)) {

        const entry: CertificationEntry = {
          name: line.replace(/[|•·]/g, ' ').trim(),
        };

        // Try to extract issuer
        const issuerMatch = line.match(/[|•·]\s*([A-Z][A-Za-z\s]+)/);
        if (issuerMatch?.[1]) {
          entry.issuer = issuerMatch[1].trim();
        }

        // Try to extract date
        const dateMatch = line.match(/(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{4}/i);
        if (dateMatch) {
          entry.issueDate = dateMatch[0];
          // Remove date from name
          entry.name = entry.name.replace(dateMatch[0], '').trim();
        }

        if (entry.name.length > 5) {
          entries.push(entry);
        }
      }
    }
  }

  return entries;
}

// ============================================================================
// PROJECTS EXTRACTION
// ============================================================================

/**
 * Extract project entries from a projects section
 * Handles formats like:
 * - "Project Name | Role | Oct 2025 - Present"
 * - "Project Name (url) - Description bullets"
 */
function extractProjects(text: string): ProjectEntry[] {
  const entries: ProjectEntry[] = [];

  // Strategy: try date ranges first (same as experience), fallback to line-based splitting
  const dateRegex = /(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{4}\s*[-–—]\s*(?:(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{4}|Present|Current|Now|Ongoing)/gi;

  const dateMatches: { match: string; index: number }[] = [];
  let match;
  while ((match = dateRegex.exec(text)) !== null) {
    dateMatches.push({ match: match[0], index: match.index });
  }

  if (dateMatches.length > 0) {
    for (let i = 0; i < dateMatches.length; i++) {
      const dateInfo = dateMatches[i]!;
      const nextDateInfo = dateMatches[i + 1];
      const prev = dateMatches[i - 1];
      const startOfEntry = i === 0 || !prev ? 0 : prev.index + prev.match.length;
      const textBeforeDate = text.substring(startOfEntry, dateInfo.index);
      const endOfEntry = nextDateInfo ? nextDateInfo.index : text.length;
      const textAfterDate = text.substring(dateInfo.index + dateInfo.match.length, endOfEntry);

      const entry = parseProjectFromContext(textBeforeDate, dateInfo.match, textAfterDate);
      if (entry && entry.name) {
        entries.push(entry);
      }
    }
  } else {
    // Fallback: split by double newlines or URL patterns
    const blocks = text.split(/\n\s*\n/).filter(b => b.trim().length > 10);
    for (const block of blocks) {
      const entry = parseProjectBlock(block);
      if (entry && entry.name) {
        entries.push(entry);
      }
    }
  }

  return entries;
}

function parseProjectFromContext(textBefore: string, dateRange: string, textAfter: string): ProjectEntry | null {
  const dateParts = dateRange.split(/\s*[-–—]\s*/);
  const startDate = dateParts[0]?.trim();
  const endDate = dateParts[1]?.trim();

  // Extract project name and role from text before date
  const cleaned = textBefore.replace(/\s+/g, ' ').trim();
  const parts = cleaned.split(/\s*[|•·]\s*/).filter(p => p.trim());

  let name = parts[0]?.trim() || '';
  let role: string | undefined;

  // Look for role patterns
  for (const part of parts.slice(1)) {
    const trimmed = part.trim();
    if (/\b(founder|developer|lead|contributor|maintainer|architect|owner|creator|engineer)\b/i.test(trimmed)) {
      role = trimmed;
    }
  }

  // Extract URL from any of the text
  const fullText = textBefore + ' ' + textAfter;
  const urlMatch = fullText.match(/https?:\/\/[^\s,)]+/);
  const url = urlMatch ? urlMatch[0] : undefined;

  // Extract achievements (bullets)
  const achievements = extractBulletPoints(textAfter);
  const description = extractDescriptionText(textAfter);
  const skills = extractSkillsFromText(fullText);

  return {
    name,
    role,
    url,
    description,
    achievements,
    skills,
    startDate,
    endDate: /present|current|now|ongoing/i.test(endDate || '') ? 'Present' : endDate,
  };
}

function parseProjectBlock(block: string): ProjectEntry | null {
  const lines = block.split('\n').map(l => l.trim()).filter(l => l);
  if (lines.length === 0) return null;

  // First line is usually the project name
  const firstLine = lines[0]!;
  const parts = firstLine.split(/\s*[|•·]\s*/).filter(p => p.trim());
  const name = parts[0]?.trim() || '';

  if (!name || name.length < 3) return null;

  let role: string | undefined;
  for (const part of parts.slice(1)) {
    if (/\b(founder|developer|lead|contributor|maintainer|architect|owner|creator|engineer)\b/i.test(part)) {
      role = part.trim();
    }
  }

  const urlMatch = block.match(/https?:\/\/[^\s,)]+/);
  const url = urlMatch ? urlMatch[0] : undefined;

  const achievements = extractBulletPoints(block);
  const skills = extractSkillsFromText(block);

  const dates = extractDatesFromText(block);

  return {
    name,
    role,
    url,
    description: undefined,
    achievements,
    skills,
    startDate: dates.start,
    endDate: dates.end,
  };
}

// ============================================================================
// ADDITIONAL INFO EXTRACTION
// ============================================================================

/**
 * Collect miscellaneous sections (languages, volunteering, awards, etc.)
 * into a single additionalInfo map
 */
function extractAdditionalInfo(sectionMap: Map<string, string>): Record<string, string[]> | undefined {
  const miscSections = ['languages', 'volunteering', 'awards', 'publications', 'interests', 'references'];
  const result: Record<string, string[]> = {};

  for (const sectionName of miscSections) {
    const content = sectionMap.get(sectionName);
    if (!content || content.trim().length === 0) continue;

    // Split by bullets, newlines, or common delimiters
    const items = content
      .split(/[•\-\*►○◦▪→|\n,;]/)
      .map(s => s.trim())
      .filter(s => s.length > 1 && s.length < 200);

    if (items.length > 0) {
      result[sectionName] = items;
    }
  }

  return Object.keys(result).length > 0 ? result : undefined;
}

// ============================================================================
// SUMMARY EXTRACTION
// ============================================================================

/**
 * Extract professional summary from summary section
 */
function extractSummary(text: string): string | undefined {
  // Just return the entire summary section content verbatim
  const cleaned = text.trim();
  return cleaned.length > 0 ? cleaned : undefined;
}

// ============================================================================
// MAIN PARSER
// ============================================================================

/**
 * Parse CV text using intelligent regex-based extraction
 * NO AI - extracts everything verbatim
 */
export function parseCV(cvText: string): ParsedCVData {
  // Detect sections
  const sections = detectSections(cvText);

  // Create a map of sections for easy access
  const sectionMap = new Map<string, string>();
  for (const section of sections) {
    sectionMap.set(section.name, section.content);
  }

  // Extract contact info (from entire document, focusing on top)
  const contactInfo = extractContactInfo(cvText.substring(0, 2000));

  // Extract name
  const fullName = extractName(cvText, contactInfo.email);

  // Extract summary
  const summary = sectionMap.has('summary')
    ? extractSummary(sectionMap.get('summary')!)
    : undefined;

  // Extract experience
  const experienceText = sectionMap.get('experience') || '';
  const experience = extractExperience(experienceText || cvText);

  // Extract education
  const educationText = sectionMap.get('education') || '';
  const education = extractEducation(educationText || cvText);

  // Extract skills
  const skillsText = sectionMap.get('skills') || '';
  const skills = extractSkills(cvText, skillsText);

  // Extract certifications
  const certificationsText = sectionMap.get('certifications') || '';
  const certifications = extractCertifications(certificationsText);

  // Extract projects
  const projectsText = sectionMap.get('projects') || '';
  const projects = projectsText ? extractProjects(projectsText) : [];

  // Extract additional/miscellaneous info
  const additionalInfo = extractAdditionalInfo(sectionMap);

  // Derive current title and company from most recent experience
  let currentTitle: string | undefined;
  let currentCompany: string | undefined;
  let experienceYears: number | undefined;

  if (experience.length > 0) {
    const current = experience.find(e => e.isCurrent) ?? experience[0]!;
    currentTitle = current.title || undefined;
    currentCompany = current.company || undefined;

    // Calculate years of experience from dates
    const allDates: number[] = [];
    for (const exp of experience) {
      if (exp.startDate) {
        const yearMatch = exp.startDate.match(/\d{4}/);
        if (yearMatch) allDates.push(parseInt(yearMatch[0]));
      }
    }
    if (allDates.length > 0) {
      const minYear = Math.min(...allDates);
      const currentYear = new Date().getFullYear();
      experienceYears = currentYear - minYear;
    }
  }

  return {
    fullName,
    email: contactInfo.email || '',
    phone: contactInfo.phone,
    location: contactInfo.location,
    linkedinUrl: contactInfo.linkedinUrl,
    portfolioUrl: contactInfo.portfolioUrl,
    summary,
    currentTitle,
    currentCompany,
    experienceYears,
    skills,
    experience,
    education,
    certifications,
    projects: projects.length > 0 ? projects : undefined,
    additionalInfo,
  };
}

// ============================================================================
// LEGACY EXPORTS (for backward compatibility)
// ============================================================================

// The parseCV function is now synchronous since it doesn't use AI
// For backward compatibility with async call sites, we also export an async version
export async function parseCVAsync(cvText: string): Promise<ParsedCVData> {
  return parseCV(cvText);
}
