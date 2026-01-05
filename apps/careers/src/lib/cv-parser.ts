// CV Parser using HuggingFace API
// Extracts candidate information from CV/Resume files
// This should match the parsing done in the HR app's groq.ts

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
  maxTokens: number = 4000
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
      temperature: 0,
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
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    return jsonMatch[0];
  }
  return text;
}

// Interface matching the HR app's groq.ts ParsedCVData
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

export async function parseCV(cvText: string): Promise<ParsedCVData> {
  // Use the same prompt as the HR app's groq.ts for consistency
  const systemPrompt = `You are a CV/Resume data extractor. Return ONLY valid JSON.

CRITICAL RULE: You are a COPY MACHINE. Copy text EXACTLY as written. NEVER summarize. NEVER paraphrase. NEVER shorten.

SKILLS - Extract only technical skills from "Skills" section (1-3 words each):
- Programming languages, frameworks, tools, platforms
- DO NOT include company names, job descriptions, or generic words

EDUCATION - Copy EXACTLY as written:
- institution, degree, field, dates, grade, achievements - all VERBATIM

WORK EXPERIENCE - Copy EXACTLY as written:
- title, company, location, dates - EXACT text
- description: COPY THE ENTIRE DESCRIPTION TEXT CHARACTER BY CHARACTER. Include ALL sentences. Do NOT summarize.
- achievements: COPY each bullet point WORD FOR WORD. Include ALL bullet points.

SUMMARY - Copy EXACTLY if present. Do NOT generate.

WARNING: If you summarize or shorten any text, the output is INVALID. Copy everything EXACTLY.`;

  const userPrompt = `COPY MACHINE MODE: Extract data from this CV. Copy ALL text EXACTLY - no summarizing.

CV TEXT:
${cvText.substring(0, 10000)}

Return JSON:
{
  "fullName": "exact name",
  "email": "email",
  "phone": "phone or null",
  "location": "exact location or null",
  "linkedinUrl": "url or null",
  "portfolioUrl": "url or null",
  "summary": "COPY the entire summary/objective section EXACTLY - every word",
  "currentTitle": "most recent job title",
  "currentCompany": "most recent company",
  "experienceYears": number or null,
  "skills": ["skill1", "skill2"],
  "experience": [
    {
      "title": "exact job title",
      "company": "exact company name",
      "location": "exact location",
      "startDate": "exact date",
      "endDate": "exact date or Present",
      "isCurrent": true/false,
      "description": "COPY THE ENTIRE JOB DESCRIPTION - ALL TEXT, ALL SENTENCES, WORD FOR WORD",
      "achievements": ["COPY bullet 1 exactly", "COPY bullet 2 exactly", "ALL bullets"],
      "skills": ["skills from this role"]
    }
  ],
  "education": [
    {
      "institution": "exact name",
      "degree": "exact degree",
      "field": "exact field",
      "startDate": "date",
      "endDate": "date",
      "grade": "only if shown, else null",
      "achievements": ["exact text"]
    }
  ]
}

REMEMBER: You are a COPY MACHINE. Include EVERY sentence from descriptions. Do NOT shorten.`;

  try {
    const responseText = await callHuggingFace(systemPrompt, userPrompt, 6000);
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
