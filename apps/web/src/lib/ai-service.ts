// HuggingFace Router API client (OpenAI-compatible)
import type { ParsedCVData } from "./cv-types";
export type { ParsedCVData } from "./cv-types";

const HF_API_URL = "https://router.huggingface.co/v1/chat/completions";

interface HFChatResponse {
  choices: Array<{
    message: {
      content: string;
    };
  }>;
}

async function callHuggingFace(
  systemPrompt: string,
  userPrompt: string,
  maxTokens: number = 2000
): Promise<string> {
  const apiToken = process.env.HF_API_TOKEN;
  const modelId = process.env.HF_MODEL_ID || "meta-llama/Llama-3.1-70B-Instruct";

  if (!apiToken) {
    throw new Error("HF_API_TOKEN environment variable is not set");
  }

  const response = await fetch(HF_API_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: modelId,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      max_tokens: maxTokens,
      temperature: 0.1,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error("HuggingFace API error:", errorText);
    throw new Error(`HuggingFace API error: ${response.status} - ${errorText}`);
  }

  const result = (await response.json()) as HFChatResponse;

  if (!result?.choices?.[0]?.message?.content) {
    throw new Error("Invalid response from HuggingFace API");
  }

  return result.choices[0].message.content;
}

function extractJSON(text: string): string {
  // Try to extract JSON from the response
  // Look for JSON object pattern
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    return jsonMatch[0];
  }
  return text;
}

export interface AIMatchScoreData {
  overallScore: number;
  overallLabel: string;
  skillsScore: number;
  skillsLabel: string;
  experienceScore: number;
  experienceLabel: string;
  educationScore: number;
  educationLabel: string;
  certificationsScore: number;
  projectsScore: number;
  projectsLabel: string;
  narrative: string;
  technicalSkills: Array<{
    skill: string;
    candidateHas: boolean;
    verifiedBy: string;
    matchConfidence: "High" | "Medium" | "Low";
  }>;
  technicalSkillsCount: number;
  technicalSkillsTotal: number;
  transferableSkills: Array<{
    skill: string;
    candidateHas: boolean;
    verifiedBy: string;
    matchConfidence: "High" | "Medium" | "Low";
  }>;
  transferableCount: number;
  transferableTotal: number;
  educationDetails: {
    candidateHighest: string;
    jobRequirement: string;
    meetsRequirement: boolean;
  };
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

export async function parseCV(cvText: string): Promise<ParsedCVData> {
  const systemPrompt = `You are an expert CV/Resume parser. Extract information from CVs and return ONLY valid JSON.

RULES:
1. SKILLS - Extract only REAL technical skills explicitly listed in a "Skills" or "Technical Skills" section:
   - Programming languages: Python, Java, C++, JavaScript, TypeScript, etc.
   - Frameworks/Libraries: React, Next.js, Flutter, TensorFlow, PyTorch, etc.
   - Tools/Platforms: AWS, GCP, Azure, Docker, Git, etc.
   - AI/ML: Machine Learning, LangChain, Transformers, RAG, etc.
   - DO NOT extract: generic words, job descriptions, company names, or achievements
   - Each skill should be 1-3 words MAX
   - Typical CV should have 20-40 skills, not 60+

2. EDUCATION - CRITICAL RULES:
   - Extract degree TYPE correctly: "Bachelor's", "Master's", "PhD", "BSc", "MSc", "MBA", "High School Diploma"
   - GRADE MATCHING IS CRITICAL: Each grade/score/CGPA MUST be assigned ONLY to the education entry it directly follows in the CV
   - If a grade appears after "High School" or under a high school section, it belongs to that high school entry ONLY
   - If no grade is mentioned for an education entry, set grade to null
   - DO NOT copy grades from one education entry to another
   - Example: If CV shows "Bachelor's at XYZ University" followed by "High School at ABC School - CGPA: 9.8", the 9.8 belongs ONLY to High School, NOT Bachelor's

3. Extract ALL work experience and education entries.`;

  const userPrompt = `Parse this CV:

${cvText.substring(0, 6000)}

Return JSON with:
- fullName: full name
- email: email
- phone: phone or null
- location: city/country or null
- linkedinUrl: LinkedIn URL or null
- portfolioUrl: portfolio/github URL or null
- summary: professional summary or null
- currentTitle: most recent job title or null
- currentCompany: most recent company or null
- experienceYears: years of experience (number) or null
- skills: array of ONLY real technical skills (programming languages, frameworks, tools, platforms). Do NOT include generic words or descriptions.
- experience: array of jobs with: title, company, location, startDate, endDate, isCurrent, description, achievements, skills
- education: array with: institution, degree (like "Bachelor's"), field, startDate, endDate, grade (ONLY if grade/score/CGPA is explicitly shown for THIS specific entry, otherwise null), achievements

IMPORTANT: Each education entry's grade field must ONLY contain the grade that is explicitly shown for that specific entry in the CV. Do NOT assign a grade from one education entry to another.

Return ONLY the JSON object, starting with {`;

  try {
    const responseText = await callHuggingFace(systemPrompt, userPrompt, 4000);
    const jsonText = extractJSON(responseText);

    const parsed = JSON.parse(jsonText);

    // Sanitize experience data to ensure arrays are always arrays
    const sanitizedExperience = (parsed.experience || []).map((exp: Record<string, unknown>) => ({
      ...exp,
      achievements: Array.isArray(exp.achievements) ? exp.achievements : [],
      skills: Array.isArray(exp.skills) ? exp.skills : [],
    }));

    // Sanitize education data to ensure achievements is always an array
    const sanitizedEducation = (parsed.education || []).map((edu: Record<string, unknown>) => ({
      ...edu,
      achievements: Array.isArray(edu.achievements) ? edu.achievements : [],
    }));

    return {
      fullName: parsed.fullName || "Unknown",
      email: parsed.email || "",
      phone: parsed.phone || undefined,
      location: parsed.location || undefined,
      linkedinUrl: parsed.linkedinUrl || undefined,
      portfolioUrl: parsed.portfolioUrl || undefined,
      summary: parsed.summary || undefined,
      currentTitle: parsed.currentTitle || undefined,
      currentCompany: parsed.currentCompany || undefined,
      experienceYears: parsed.experienceYears || undefined,
      skills: Array.isArray(parsed.skills) ? parsed.skills : [],
      experience: sanitizedExperience,
      education: sanitizedEducation,
      certifications: Array.isArray(parsed.certifications)
        ? parsed.certifications.map((cert: Record<string, unknown>) => ({
            name: String(cert.name || ""),
            issuer: cert.issuer ? String(cert.issuer) : undefined,
            issueDate: cert.issueDate ? String(cert.issueDate) : undefined,
            expiryDate: cert.expiryDate ? String(cert.expiryDate) : undefined,
            credentialId: cert.credentialId ? String(cert.credentialId) : undefined,
            credentialUrl: cert.credentialUrl ? String(cert.credentialUrl) : undefined,
          }))
        : [],
    };
  } catch (error) {
    console.error("Failed to parse CV:", error);
    throw new Error("Failed to parse CV data from AI response");
  }
}

// ============================================================================
// LLM Inference Layer (focused - only assesses what deterministic matching can't)
// ============================================================================

export interface LLMInferenceInput {
  candidateData: ParsedCVData;
  jobTitle: string;
  jobDescription: string;
  jobRequirements: string[];
  jobDepartment?: string;
  unmatchedRequiredSkills: string[];
  unmatchedPreferredSkills: string[];
}

export interface LLMInferenceOutput {
  inferredSkills: Array<{
    skill: string;
    hasSkill: boolean;
    confidence: "High" | "Medium" | "Low";
  }>;
  experienceRelevance: number; // 0-100
  experienceAssessment: string;
  projectRelevance: number; // 0-100
  projectAssessment: string;
  transferableSkills: Array<{
    skill: string;
    demonstrated: boolean;
    evidence: string;
  }>;
  narrative: string;
}

export async function runLLMInference(input: LLMInferenceInput): Promise<LLMInferenceOutput> {
  const { candidateData, jobTitle, jobDescription, jobRequirements, jobDepartment } = input;

  // Build experience summary
  const experienceSummary = candidateData.experience
    .slice(0, 5)
    .map((exp) =>
      `${exp.title} at ${exp.company}${exp.startDate ? ` (${exp.startDate}–${exp.endDate || "Present"})` : ""}: ${exp.description || ""} ${exp.achievements?.slice(0, 3).join("; ") || ""}`
    )
    .join("\n");

  // Build projects summary
  const projectsSummary = (candidateData.projects || [])
    .slice(0, 5)
    .map((p) =>
      `${p.name}${p.description ? `: ${p.description}` : ""}${p.skills?.length ? ` [${p.skills.join(", ")}]` : ""}${p.achievements?.length ? ` - ${p.achievements.slice(0, 2).join("; ")}` : ""}`
    )
    .join("\n");

  // Build education summary
  const educationSummary = candidateData.education
    .map((edu) => `${edu.degree || "Degree"} in ${edu.field || "N/A"} from ${edu.institution}`)
    .join("; ");

  // Build certifications summary
  const certsSummary = (candidateData.certifications || [])
    .map((c) => `${c.name}${c.issuer ? ` (${c.issuer})` : ""}`)
    .join("; ");

  const systemPrompt = `You are a strict recruitment analyst. You will be given a candidate profile and a job description.
Your task is to assess ONLY what cannot be determined by keyword matching.

CRITICAL RULES:
- Be STRICT. A software engineer applying for a marketing role should get LOW experience relevance (<20).
- Only mark a skill as "hasSkill": true if there is STRONG evidence from their work experience, projects, or certifications.
- experienceRelevance should reflect how well the candidate's CAREER PATH and DOMAIN align with this role.
- A candidate with zero relevant industry experience should get experienceRelevance below 20.
- Only give experienceRelevance above 70 for directly relevant industry + role experience.
- projectRelevance should reflect how relevant the candidate's projects are to this specific role.
- If no projects exist, set projectRelevance to 0 and projectAssessment to "No projects listed".
- Return ONLY valid JSON, no other text.`;

  const unmatchedReqStr = input.unmatchedRequiredSkills.length > 0
    ? input.unmatchedRequiredSkills.join(", ")
    : "(all required skills already matched deterministically)";

  const unmatchedPrefStr = input.unmatchedPreferredSkills.length > 0
    ? input.unmatchedPreferredSkills.join(", ")
    : "(none)";

  const userPrompt = `## JOB
Title: ${jobTitle}
${jobDepartment ? `Department: ${jobDepartment}` : ""}
Description: ${jobDescription.substring(0, 2000)}
Requirements: ${jobRequirements.join("; ")}

## CANDIDATE
Name: ${candidateData.fullName}
Current: ${candidateData.currentTitle || "N/A"} at ${candidateData.currentCompany || "N/A"}
Years: ${candidateData.experienceYears || "Unknown"}
Listed Skills: ${candidateData.skills.join(", ")}

## EXPERIENCE
${experienceSummary.substring(0, 3000) || "No experience listed"}

## PROJECTS
${projectsSummary.substring(0, 1500) || "No projects listed"}

## EDUCATION
${educationSummary || "No education listed"}

## CERTIFICATIONS
${certsSummary || "None"}

## SKILLS TO ASSESS (not matched by keyword)
Required: ${unmatchedReqStr}
Preferred (nice-to-have): ${unmatchedPrefStr}

Return JSON:
{
  "inferredSkills": [{"skill":"skill name","hasSkill":true/false,"confidence":"High/Medium/Low"}],
  "experienceRelevance": 0-100,
  "experienceAssessment": "1-2 sentence assessment of career relevance",
  "projectRelevance": 0-100,
  "projectAssessment": "1-2 sentence assessment of project relevance",
  "transferableSkills": [{"skill":"Communication","demonstrated":true/false,"evidence":"brief evidence"}],
  "narrative": "2-3 sentence match summary. Be specific about strengths and gaps."
}

Return ONLY the JSON object, starting with {`;

  try {
    const maxTokens = Math.min(3000, 1500 + input.unmatchedRequiredSkills.length * 40);
    const responseText = await callHuggingFace(systemPrompt, userPrompt, maxTokens);
    const jsonText = extractJSON(responseText);
    const parsed = JSON.parse(jsonText);

    return {
      inferredSkills: Array.isArray(parsed.inferredSkills) ? parsed.inferredSkills : [],
      experienceRelevance: Math.max(0, Math.min(100, Math.round(parsed.experienceRelevance || 0))),
      experienceAssessment: parsed.experienceAssessment || "Assessment not available.",
      projectRelevance: Math.max(0, Math.min(100, Math.round(parsed.projectRelevance || 0))),
      projectAssessment: parsed.projectAssessment || "No project assessment available.",
      transferableSkills: Array.isArray(parsed.transferableSkills) ? parsed.transferableSkills : [],
      narrative: parsed.narrative || "Match analysis not available.",
    };
  } catch (error) {
    console.error("Failed to run LLM inference:", error);
    // Return safe defaults so scoring can still proceed with deterministic results
    return {
      inferredSkills: input.unmatchedRequiredSkills.map((s) => ({
        skill: s,
        hasSkill: false,
        confidence: "Low" as const,
      })),
      experienceRelevance: 30,
      experienceAssessment: "LLM analysis unavailable. Using default score.",
      projectRelevance: 0,
      projectAssessment: "LLM analysis unavailable.",
      transferableSkills: [],
      narrative: "AI analysis was not available. Score is based on deterministic matching only.",
    };
  }
}

export interface ParsedJobDescriptionData {
  title: string;
  enhancedDescription: string;
  requirements: string[];
  requiredSkills: string[];
  preferredSkills: string[];
  benefits: string[];
  department: string;
  employmentType: string;
  location?: string;
  salaryMin?: number;
  salaryMax?: number;
}

export async function parseJobDescriptionFromFile(
  rawText: string
): Promise<ParsedJobDescriptionData> {
  const systemPrompt = `You are an HR expert. Parse job descriptions and return ONLY valid JSON.
IMPORTANT: For requiredSkills and preferredSkills, extract SHORT KEYWORD skills only (1-3 words each), NOT full sentences.
Examples of good skills: "Python", "React", "AWS", "Machine Learning", "Docker", "SQL"
Examples of BAD skills: "Strong programming skills in Python with experience in TensorFlow" (too long)`;

  const userPrompt = `Parse this job description:

${rawText.substring(0, 2500)}

Return JSON with these rules:
- title: job title
- enhancedDescription: professional description 2-3 paragraphs
- requirements: array of job requirements (can be sentences)
- requiredSkills: array of SHORT KEYWORD skills only (1-3 words max like "Python", "React", "AWS")
- preferredSkills: array of SHORT KEYWORD skills only (1-3 words max)
- benefits: array of benefits
- department: one of Engineering/Sales/Marketing/Design/Operations/HR/Finance/Product/Support
- employmentType: one of FULL_TIME/PART_TIME/CONTRACT/INTERNSHIP
- location: location string or "Remote"
- salaryMin: number or null
- salaryMax: number or null

Return ONLY the JSON object, starting with {`;

  try {
    const responseText = await callHuggingFace(systemPrompt, userPrompt, 2000);
    const jsonText = extractJSON(responseText);

    const parsed = JSON.parse(jsonText);
    return {
      title: parsed.title || "Untitled Position",
      enhancedDescription: parsed.enhancedDescription || rawText,
      requirements: parsed.requirements || [],
      requiredSkills: parsed.requiredSkills || [],
      preferredSkills: parsed.preferredSkills || [],
      benefits: parsed.benefits || [],
      department: parsed.department || "General",
      employmentType: parsed.employmentType || "FULL_TIME",
      location: parsed.location || undefined,
      salaryMin: parsed.salaryMin || undefined,
      salaryMax: parsed.salaryMax || undefined,
    };
  } catch (error) {
    console.error("Failed to parse job description:", error);
    return {
      title: "Untitled Position",
      enhancedDescription: rawText,
      requirements: [],
      requiredSkills: [],
      preferredSkills: [],
      benefits: [],
      department: "General",
      employmentType: "FULL_TIME",
    };
  }
}

export async function parseJobDescription(
  title: string,
  description: string
): Promise<{
  enhancedDescription: string;
  requirements: string[];
  benefits: string[];
  department: string;
  employmentType: string;
  salaryMin?: number;
  salaryMax?: number;
}> {
  const systemPrompt = `You are an HR expert. Enhance job postings and return ONLY valid JSON, no other text or explanation.`;

  const userPrompt = `Enhance this job posting:
Title: ${title}
Description: ${description.substring(0, 1500)}

Return JSON:
{"enhancedDescription":"well-formatted professional description","requirements":["list"],"benefits":["list"],"department":"Engineering/Sales/Marketing/Design/Operations/HR/Finance","employmentType":"FULL_TIME/PART_TIME/CONTRACT/INTERNSHIP","salaryMin":null,"salaryMax":null}

Return ONLY the JSON object, starting with {`;

  try {
    const responseText = await callHuggingFace(systemPrompt, userPrompt, 1500);
    const jsonText = extractJSON(responseText);

    const parsed = JSON.parse(jsonText);
    return {
      enhancedDescription: parsed.enhancedDescription || description,
      requirements: parsed.requirements || [],
      benefits: parsed.benefits || [],
      department: parsed.department || "General",
      employmentType: parsed.employmentType || "FULL_TIME",
      salaryMin: parsed.salaryMin || undefined,
      salaryMax: parsed.salaryMax || undefined,
    };
  } catch (error) {
    console.error("Failed to parse job description:", error);
    return {
      enhancedDescription: description,
      requirements: [],
      benefits: [],
      department: "General",
      employmentType: "FULL_TIME",
    };
  }
}
