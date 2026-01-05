// HuggingFace Router API client (OpenAI-compatible)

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
  const modelId = process.env.HF_MODEL_ID || "meta-llama/Llama-3.2-3B-Instruct";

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

export interface ParsedCVData {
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
  skills: string[];
  experience: Array<{
    title: string;
    company: string;
    location?: string;
    startDate?: string;
    endDate?: string;
    isCurrent: boolean;
    description?: string;
    achievements: string[];
    skills: string[];
  }>;
  education: Array<{
    institution: string;
    degree?: string;
    field?: string;
    startDate?: string;
    endDate?: string;
    grade?: string;
    achievements: string[];
  }>;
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
      skills: parsed.skills || [],
      experience: parsed.experience || [],
      education: parsed.education || [],
    };
  } catch (error) {
    console.error("Failed to parse CV:", error);
    throw new Error("Failed to parse CV data from AI response");
  }
}

export async function calculateAIMatchScore(
  candidateData: ParsedCVData,
  jobData: {
    title: string;
    description: string;
    requirements: string[];
    requiredSkills?: string[];
    preferredSkills?: string[];
    educationRequirement?: string;
    department?: string;
  }
): Promise<AIMatchScoreData> {
  // Use requiredSkills if available, otherwise fall back to requirements
  const jobSkills = jobData.requiredSkills?.length
    ? jobData.requiredSkills
    : jobData.requirements;
  const totalJobSkills = jobSkills.length || 5;

  // Define soft/transferable skills - these are NOT from the job, but universal soft skills
  const softSkills = ["Communication", "Teamwork", "Leadership", "Problem Solving", "Adaptability", "Time Management", "Critical Thinking", "Collaboration"];
  const totalSoftSkills = softSkills.length;

  // Get candidate's highest education
  const candidateEducation = candidateData.education?.[0];
  const candidateDegree = candidateEducation?.degree || "Unknown";
  const educationReq = jobData.educationRequirement || "Not specified";

  // Build candidate experience summary for inference
  const experienceSummary = candidateData.experience
    .map((exp) => `${exp.title} at ${exp.company}: ${exp.description || ""} ${exp.achievements?.join(", ") || ""}`)
    .join(" | ");

  const systemPrompt = `You are a recruitment AI. Analyze candidate-job match and return ONLY valid JSON, no other text or explanation.

IMPORTANT RULES FOR TECHNICAL SKILLS:
1. technicalSkillsTotal MUST equal exactly ${totalJobSkills} (the number of required skills from the job)
2. technicalSkills array MUST have exactly ${totalJobSkills} items - one for each required skill
3. For EACH technical skill, check in this order:
   a) FIRST: Is the skill EXPLICITLY listed in the candidate's skills list? If yes: candidateHas=true, verifiedBy="Listed in CV"
   b) SECOND: If NOT explicitly listed, can it be INFERRED from their job titles, descriptions, or experience? If yes: candidateHas=true, verifiedBy="+ Inferred" (from context)
   c) If neither: candidateHas=false, verifiedBy="—"

IMPORTANT RULES FOR TRANSFERABLE SKILLS:
4. Transferable skills are SOFT SKILLS like: ${softSkills.join(", ")}
5. These are NOT technical skills - they are personal/professional characteristics
6. Infer these from the candidate's experience descriptions, achievements, job titles, and years of experience
7. transferableTotal MUST equal exactly ${totalSoftSkills}

OTHER RULES:
8. For educationDetails.jobRequirement, use "${educationReq}" exactly as provided
9. Compare candidate's education "${candidateDegree}" against job requirement to set meetsRequirement`;

  const userPrompt = `CANDIDATE: ${candidateData.fullName}
Current Role: ${candidateData.currentTitle || "N/A"} at ${candidateData.currentCompany || "N/A"}
Candidate Listed Skills: ${candidateData.skills.join(", ")}
Experience: ${candidateData.experienceYears || "Unknown"} years
Candidate Experience Details: ${experienceSummary.substring(0, 1500)}
Candidate Education: ${candidateDegree}

JOB: ${jobData.title}
Required Technical Skills (${totalJobSkills} total): ${jobSkills.join(", ")}
Education Requirement: ${educationReq}

TASK:
1. For each of the ${totalJobSkills} required technical skills, check if the candidate has it:
   - If skill is in "Candidate Listed Skills" → candidateHas: true, verifiedBy: "Listed in CV"
   - If skill is NOT listed but can be inferred from experience → candidateHas: true, verifiedBy: "+ Inferred"
   - If skill is not found → candidateHas: false, verifiedBy: "—"

2. For transferable/soft skills (${softSkills.join(", ")}), infer from their experience which ones they demonstrate.

Return match analysis JSON:
{
  "overallScore": 1-5,
  "overallLabel": "Very High/High/Medium/Low/Very Low",
  "skillsScore": 0-100,
  "skillsLabel": "brief assessment",
  "experienceScore": 0-100,
  "experienceLabel": "brief assessment",
  "educationScore": 0-100,
  "educationLabel": "${educationReq === "Not specified" || educationReq === "None" ? "Not Required" : "brief assessment"}",
  "narrative": "2-3 sentences about overall match quality",
  "technicalSkills": [
    {"skill": "skill name from job requirements", "candidateHas": true/false, "verifiedBy": "Listed in CV" or "+ Inferred" or "—", "matchConfidence": "High/Medium/Low"}
  ],
  "technicalSkillsCount": number of technical skills candidate has,
  "technicalSkillsTotal": ${totalJobSkills},
  "transferableSkills": [
    {"skill": "soft skill name", "candidateHas": true/false, "verifiedBy": "Inferred from experience" or "—", "matchConfidence": "High/Medium/Low"}
  ],
  "transferableCount": number of soft skills demonstrated,
  "transferableTotal": ${totalSoftSkills},
  "educationDetails": {
    "candidateHighest": "${candidateDegree}",
    "jobRequirement": "${educationReq}",
    "meetsRequirement": true/false based on comparison
  }
}

Return ONLY the JSON object, starting with {`;

  try {
    // Increase tokens for larger skill sets
    const maxTokens = Math.min(4000, 1500 + totalJobSkills * 50);
    const responseText = await callHuggingFace(systemPrompt, userPrompt, maxTokens);
    const jsonText = extractJSON(responseText);

    const parsed = JSON.parse(jsonText);
    let overallScore = Math.round(parsed.overallScore || 3);
    overallScore = Math.max(1, Math.min(5, overallScore));

    const labelMap: Record<number, string> = {
      5: "Very High",
      4: "High",
      3: "Medium",
      2: "Low",
      1: "Very Low",
    };

    // Determine education label - use "Not Required" if no education requirement
    const educationLabel =
      educationReq === "Not specified" || educationReq === "None"
        ? "Not Required"
        : parsed.educationLabel || "Medium";

    return {
      overallScore,
      overallLabel: labelMap[overallScore] || "Medium",
      skillsScore: parsed.skillsScore || 50,
      skillsLabel: parsed.skillsLabel || "Medium",
      experienceScore: parsed.experienceScore || 50,
      experienceLabel: parsed.experienceLabel || "Medium",
      educationScore: parsed.educationScore || 50,
      educationLabel,
      narrative: parsed.narrative || "Match analysis not available.",
      technicalSkills: parsed.technicalSkills || [],
      technicalSkillsCount: parsed.technicalSkillsCount || 0,
      technicalSkillsTotal: parsed.technicalSkillsTotal || totalJobSkills,
      transferableSkills: parsed.transferableSkills || [],
      transferableCount: parsed.transferableCount || 0,
      transferableTotal: parsed.transferableTotal || totalSoftSkills,
      educationDetails: parsed.educationDetails || {
        candidateHighest: candidateDegree,
        jobRequirement: educationReq,
        meetsRequirement: educationReq === "Not specified" || educationReq === "None",
      },
    };
  } catch (error) {
    console.error("Failed to calculate match score:", error);
    throw new Error("Failed to calculate match score from AI response");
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

// Backward compatibility export
export function getGroqClient() {
  console.warn("getGroqClient is deprecated - using HuggingFace API instead");
  return null;
}
