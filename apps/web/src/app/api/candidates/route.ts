import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { calculateAIMatchScore, ParsedCVData } from "@/lib/groq";
import { getCurrentUser } from "@/lib/auth";
import {
  parsePaginationParams,
  calculateSkip,
  createPaginatedResponse,
} from "@/lib/pagination";
import { cacheAside, cacheDelete, CACHE_KEYS, CACHE_TTL } from "@/lib/redis";

// Helper function to parse date strings in various formats (MM/YYYY, YYYY-MM, Month YYYY, etc.)
function parseDate(dateStr: string | undefined | null): Date | null {
  if (!dateStr) return null;

  // Try parsing various date formats
  const formats = [
    // MM/YYYY format (e.g., "09/2023")
    /^(\d{1,2})\/(\d{4})$/,
    // YYYY-MM format (e.g., "2023-09")
    /^(\d{4})-(\d{1,2})$/,
    // Month YYYY format (e.g., "September 2023" or "Sep 2023")
    /^([A-Za-z]+)\s+(\d{4})$/,
  ];

  // Try MM/YYYY format
  const mmYYYY = dateStr.match(/^(\d{1,2})\/(\d{4})$/);
  if (mmYYYY) {
    const month = parseInt(mmYYYY[1]) - 1; // 0-indexed
    const year = parseInt(mmYYYY[2]);
    return new Date(year, month, 1);
  }

  // Try YYYY-MM format
  const yyyyMM = dateStr.match(/^(\d{4})-(\d{1,2})$/);
  if (yyyyMM) {
    const year = parseInt(yyyyMM[1]);
    const month = parseInt(yyyyMM[2]) - 1;
    return new Date(year, month, 1);
  }

  // Try Month YYYY format
  const monthYear = dateStr.match(/^([A-Za-z]+)\s+(\d{4})$/);
  if (monthYear) {
    const monthNames = ['january', 'february', 'march', 'april', 'may', 'june',
                        'july', 'august', 'september', 'october', 'november', 'december'];
    const monthName = monthYear[1].toLowerCase();
    const monthIndex = monthNames.findIndex(m => m.startsWith(monthName.slice(0, 3)));
    if (monthIndex !== -1) {
      return new Date(parseInt(monthYear[2]), monthIndex, 1);
    }
  }

  // Try standard Date parsing as fallback
  const parsed = new Date(dateStr);
  if (!isNaN(parsed.getTime())) {
    return parsed;
  }

  return null;
}

// Helper function to calculate AI match score for an application
async function calculateMatchScoreForApplication(applicationId: string) {
  try {
    const application = await prisma.application.findUnique({
      where: { id: applicationId },
      include: {
        candidate: {
          include: {
            experience: true,
            education: true,
          },
        },
        job: true,
      },
    });

    if (!application) {
      console.error("Application not found for AI match:", applicationId);
      return null;
    }

    const { candidate, job } = application;

    if (!candidate) {
      console.error("Candidate not found for application:", applicationId);
      return null;
    }

    // Build parsed CV data from candidate
    const candidateData: ParsedCVData = {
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
    };

    // Calculate AI match score using Groq
    const matchScoreData = await calculateAIMatchScore(candidateData, {
      title: job.title,
      description: job.description,
      requirements: job.requirements || [],
      department: job.department || undefined,
    });

    // Upsert the match score
    const matchScore = await prisma.aIMatchScore.upsert({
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
        narrative: matchScoreData.narrative,
        technicalSkills: matchScoreData.technicalSkills,
        technicalSkillsCount: matchScoreData.technicalSkillsCount,
        technicalSkillsTotal: matchScoreData.technicalSkillsTotal,
        transferableSkills: matchScoreData.transferableSkills,
        transferableCount: matchScoreData.transferableCount,
        transferableTotal: matchScoreData.transferableTotal,
        educationDetails: matchScoreData.educationDetails,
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
        narrative: matchScoreData.narrative,
        technicalSkills: matchScoreData.technicalSkills,
        technicalSkillsCount: matchScoreData.technicalSkillsCount,
        technicalSkillsTotal: matchScoreData.technicalSkillsTotal,
        transferableSkills: matchScoreData.transferableSkills,
        transferableCount: matchScoreData.transferableCount,
        transferableTotal: matchScoreData.transferableTotal,
        educationDetails: matchScoreData.educationDetails,
      },
    });

    // Update the application's matchScore field
    await prisma.application.update({
      where: { id: applicationId },
      data: { matchScore: matchScoreData.overallScore },
    });

    console.log(`AI match score calculated for application ${applicationId}: ${matchScoreData.overallScore}`);
    return matchScore;
  } catch (error) {
    console.error("Error calculating AI match score:", error);
    return null;
  }
}

// GET /api/candidates - List all candidates with filters and pagination
export async function GET(request: Request) {
  try {
    // Get the authenticated user
    const authUser = await getCurrentUser();
    if (!authUser) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }
    const companyId = authUser.companyId;

    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search");
    const status = searchParams.get("status");
    const location = searchParams.get("location");
    const source = searchParams.get("source");
    const jobId = searchParams.get("jobId");

    // Parse pagination params
    const paginationParams = parsePaginationParams(searchParams);
    const { page, limit, sortOrder } = paginationParams;
    const skip = calculateSkip(page!, limit!);

    // Build where clause once
    const whereClause = {
      companyId,
      ...(search && {
        OR: [
          { fullName: { contains: search, mode: "insensitive" as const } },
          { email: { contains: search, mode: "insensitive" as const } },
          { currentTitle: { contains: search, mode: "insensitive" as const } },
        ],
      }),
      ...(location && { location: { contains: location, mode: "insensitive" as const } }),
      ...(source && { source }),
    };

    // Get total count and candidates in parallel
    const [total, candidates] = await Promise.all([
      prisma.candidate.count({ where: whereClause }),
      prisma.candidate.findMany({
        where: whereClause,
        select: {
          id: true,
          email: true,
          fullName: true,
          phone: true,
          location: true,
          resumeUrl: true,
          linkedinUrl: true,
          portfolioUrl: true,
          skills: true,
          experienceYears: true,
          currentTitle: true,
          currentCompany: true,
          source: true,
          createdAt: true,
          updatedAt: true,
          accountId: true, // For registration status indicator
          applications: {
            select: {
              id: true,
              status: true,
              matchScore: true,
              createdAt: true,
              job: {
                select: { id: true, title: true, department: true },
              },
            },
            ...(jobId && { where: { jobId } }),
            ...(status && { where: { status: status as any } }),
          },
          addedBy: {
            select: { id: true, fullName: true, role: true },
          },
          // Include tags and communities directly to avoid N+1 queries
          _count: {
            select: {
              applications: true,
              attachments: true,
            },
          },
        },
        orderBy: { createdAt: sortOrder },
        skip,
        take: limit,
      }),
    ]);

    // Get tags and communities in batch for all candidates
    const candidateIds = candidates.map((c) => c.id);

    const [allTags, allCommunities] = await Promise.all([
      prisma.candidateTag.findMany({
        where: { candidateId: { in: candidateIds } },
        include: { tag: true },
      }),
      prisma.communityMember.findMany({
        where: { candidateId: { in: candidateIds } },
        include: { community: true },
      }),
    ]);

    // Group tags and communities by candidateId
    const tagsByCandidate = new Map<string, typeof allTags>();
    allTags.forEach((t) => {
      if (!tagsByCandidate.has(t.candidateId)) {
        tagsByCandidate.set(t.candidateId, []);
      }
      tagsByCandidate.get(t.candidateId)!.push(t);
    });

    const communitiesByCandidate = new Map<string, typeof allCommunities>();
    allCommunities.forEach((c) => {
      if (!communitiesByCandidate.has(c.candidateId)) {
        communitiesByCandidate.set(c.candidateId, []);
      }
      communitiesByCandidate.get(c.candidateId)!.push(c);
    });

    // Merge tags and communities with candidates
    const candidatesWithExtras = candidates.map((candidate) => ({
      ...candidate,
      tags: (tagsByCandidate.get(candidate.id) || []).map((t) => t.tag),
      communities: (communitiesByCandidate.get(candidate.id) || []).map((c) => c.community),
    }));

    // Return paginated response
    const response = createPaginatedResponse(candidatesWithExtras, total, paginationParams);
    return NextResponse.json({ success: true, ...response });
  } catch (error) {
    console.error("Error fetching candidates:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch candidates" },
      { status: 500 }
    );
  }
}

// POST /api/candidates - Create a new candidate (supports CV-parsed data)
export async function POST(request: Request) {
  try {
    // Get the authenticated user
    const authUser = await getCurrentUser();
    if (!authUser) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }
    const companyId = authUser.companyId;

    const body = await request.json();

    // Use authenticated user as addedById for recruiter-added candidates
    const addedById = body.source === "Recruiter" ? authUser.id : null;

    // Check if candidate already exists
    const existingCandidate = await prisma.candidate.findUnique({
      where: {
        email_companyId: {
          email: body.email,
          companyId,
        },
      },
    });

    if (existingCandidate) {
      return NextResponse.json(
        { success: false, error: "A candidate with this email already exists" },
        { status: 400 }
      );
    }

    // Create candidate with parsed CV data
    const candidate = await prisma.candidate.create({
      data: {
        email: body.email,
        fullName: body.fullName,
        phone: body.phone,
        location: body.location,
        resumeUrl: body.resumeUrl,
        resumeFileName: body.resumeFileName,
        resumeStoragePath: body.resumeStoragePath,
        linkedinUrl: body.linkedinUrl,
        portfolioUrl: body.portfolioUrl,
        skills: body.skills || [],
        experienceYears: body.experienceYears,
        currentTitle: body.currentTitle,
        currentCompany: body.currentCompany,
        summary: body.summary,
        parsedData: body.parsedData || null, // Store full AI parse result
        source: body.source || "Direct Add",
        companyId,
        addedById, // Track who added this candidate
        // Create experience entries if provided (filter out entries without company)
        experience: body.experience?.length
          ? {
              create: body.experience
                .filter((exp: { company?: string | null }) => exp.company) // company is required
                .map(
                  (exp: {
                    title: string;
                    company: string;
                    location?: string;
                    startDate?: string;
                    endDate?: string;
                    isCurrent?: boolean;
                    description?: string;
                    achievements?: string[];
                    skills?: string[];
                  }) => ({
                    title: exp.title,
                    company: exp.company,
                    location: exp.location,
                    startDate: parseDate(exp.startDate),
                    endDate: parseDate(exp.endDate),
                    isCurrent: exp.isCurrent || false,
                    description: exp.description,
                    achievements: exp.achievements || [],
                    skills: exp.skills || [],
                  })
                ),
            }
          : undefined,
        // Create education entries if provided
        education: body.education?.length
          ? {
              create: body.education.map(
                (edu: {
                  institution: string;
                  degree?: string;
                  field?: string;
                  startDate?: string;
                  endDate?: string;
                  grade?: string;
                  achievements?: string[];
                }) => ({
                  institution: edu.institution,
                  degree: edu.degree,
                  field: edu.field,
                  startDate: parseDate(edu.startDate),
                  endDate: parseDate(edu.endDate),
                  grade: edu.grade,
                  achievements: edu.achievements || [],
                })
              ),
            }
          : undefined,
      },
      include: {
        experience: true,
        education: true,
        addedBy: {
          select: { id: true, fullName: true, role: true },
        },
      },
    });

    // If jobId is provided, create an application and calculate AI match score
    if (body.jobId) {
      const application = await prisma.application.create({
        data: {
          jobId: body.jobId,
          candidateId: candidate.id,
          status: "NEW",
          source: body.source || "Direct Add",
          addedById: addedById, // Track who added this application (for recruiter-added)
        },
      });

      // Calculate AI match score automatically (non-blocking)
      // We use Promise.resolve().then() to not block the response
      Promise.resolve().then(() => {
        calculateMatchScoreForApplication(application.id).catch((err) => {
          console.error("Failed to calculate AI match score:", err);
        });
      });
    }

    // Invalidate candidates cache (fire and forget)
    cacheDelete(CACHE_KEYS.candidates(companyId)).catch(() => {});

    return NextResponse.json({ success: true, data: candidate });
  } catch (error) {
    console.error("Error creating candidate:", error);
    return NextResponse.json(
      { success: false, error: "Failed to create candidate" },
      { status: 500 }
    );
  }
}
