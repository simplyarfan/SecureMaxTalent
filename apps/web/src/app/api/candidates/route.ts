import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { calculateAndSaveAIMatchScore } from "@/lib/ai-match";
import { getCurrentUser } from "@/lib/auth";
import {
  parsePaginationParams,
  calculateSkip,
  createPaginatedResponse,
} from "@/lib/pagination";
import { cacheAside, cacheDelete, CACHE_KEYS, CACHE_TTL } from "@/lib/redis";
import type { ApplicationStatus } from "@prisma/client";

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
// Delegates to the centralized hybrid scoring pipeline
async function calculateMatchScoreForApplication(applicationId: string) {
  const result = await calculateAndSaveAIMatchScore(applicationId);
  if (!result.success) {
    console.error("Error calculating AI match score:", result.error);
    return null;
  }
  return prisma.aIMatchScore.findUnique({ where: { applicationId } });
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
    const includeAnonymous = searchParams.get("includeAnonymous") !== "false"; // Include by default

    // Parse pagination params
    const paginationParams = parsePaginationParams(searchParams);
    const { page, limit, sortOrder } = paginationParams;
    const skip = calculateSkip(page!, limit!);

    // Build cache key from all filter params
    const cacheKey = `candidates:${companyId}:${page}:${limit}:${sortOrder}:${search || ""}:${status || ""}:${location || ""}:${source || ""}:${jobId || ""}:${includeAnonymous}`;

    const result = await cacheAside(
      cacheKey,
      async () => {
        // Build where clause for registered candidates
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

        // Build where clause for guest applicants (anonymous candidates)
        const guestWhereClause = {
          companyId,
          ...(search && {
            OR: [
              { fullName: { contains: search, mode: "insensitive" as const } },
              { email: { contains: search, mode: "insensitive" as const } },
            ],
          }),
          ...(location && { location: { contains: location, mode: "insensitive" as const } }),
        };

        // Get candidates and guest applicants in parallel
        const [candidateCount, candidates, guestApplicants] = await Promise.all([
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
                ...(status && { where: { status: status as ApplicationStatus } }),
              },
              addedBy: {
                select: { id: true, fullName: true, role: true },
              },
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
          // Only fetch guest applicants if we're including anonymous
          includeAnonymous ? prisma.guestApplicant.findMany({
            where: guestWhereClause,
            select: {
              id: true,
              email: true,
              fullName: true,
              phone: true,
              location: true,
              linkedinUrl: true,
              portfolioUrl: true,
              cvFileUrl: true,
              cvFileName: true,
              parsedData: true,
              createdAt: true,
              updatedAt: true,
              application: {
                select: {
                  id: true,
                  status: true,
                  matchScore: true,
                  createdAt: true,
                  job: {
                    select: { id: true, title: true, department: true },
                  },
                },
              },
            },
            orderBy: { createdAt: sortOrder },
          }) : Promise.resolve([]),
        ]);

        // Get tags and communities in batch for fetched candidates only
        const candidateIds = candidates.map((c) => c.id);

        const [allTags, allCommunities] = candidateIds.length > 0
          ? await Promise.all([
              prisma.candidateTag.findMany({
                where: { candidateId: { in: candidateIds } },
                include: { tag: true },
              }),
              prisma.communityMember.findMany({
                where: { candidateId: { in: candidateIds } },
                include: { community: true },
              }),
            ])
          : [[], []];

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
          isAnonymous: false,
          tags: (tagsByCandidate.get(candidate.id) || []).map((t) => t.tag),
          communities: (communitiesByCandidate.get(candidate.id) || []).map((c) => c.community),
        }));

        // Transform guest applicants to match candidate shape
        const guestApplicantsAsCandidates = guestApplicants.map((guest) => {
          const parsedData = guest.parsedData as { skills?: string[]; currentTitle?: string; currentCompany?: string; experienceYears?: number } | null;

          return {
            id: `guest_${guest.id}`,
            guestApplicantId: guest.id,
            email: guest.email,
            fullName: guest.fullName,
            phone: guest.phone,
            location: guest.location,
            resumeUrl: guest.cvFileUrl,
            linkedinUrl: guest.linkedinUrl,
            portfolioUrl: guest.portfolioUrl,
            skills: parsedData?.skills || [],
            experienceYears: parsedData?.experienceYears || null,
            currentTitle: parsedData?.currentTitle || null,
            currentCompany: parsedData?.currentCompany || null,
            source: "Anonymous Application",
            createdAt: guest.createdAt,
            updatedAt: guest.updatedAt,
            accountId: null,
            isAnonymous: true,
            applications: guest.application ? [{
              id: guest.application.id,
              status: guest.application.status,
              matchScore: guest.application.matchScore,
              createdAt: guest.application.createdAt,
              job: guest.application.job,
            }] : [],
            addedBy: null,
            tags: [],
            communities: [],
            _count: {
              applications: guest.application ? 1 : 0,
              attachments: 0,
            },
          };
        });

        // Deduplicate: exclude guests whose email already has a Candidate record
        const candidateEmails = new Set(candidates.map((c) => c.email.toLowerCase()));
        let filteredGuestApplicants = guestApplicantsAsCandidates.filter(
          (g) => !candidateEmails.has(g.email.toLowerCase())
        );

        if (status) {
          filteredGuestApplicants = filteredGuestApplicants.filter(
            (g) => g.applications.some((app) => app.status === status)
          );
        }
        if (jobId) {
          filteredGuestApplicants = filteredGuestApplicants.filter(
            (g) => g.applications.some((app) => app.job.id === jobId)
          );
        }

        // Combine: DB-paginated candidates first, then matching guests
        const allCandidates = [...candidatesWithExtras, ...filteredGuestApplicants];

        const total = candidateCount + (includeAnonymous ? filteredGuestApplicants.length : 0);

        return createPaginatedResponse(allCandidates, total, paginationParams);
      },
      CACHE_TTL.MEDIUM // 5 minutes
    );

    return NextResponse.json({ success: true, ...result });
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
        // Create certification entries if provided
        certifications: body.certifications?.length
          ? {
              create: body.certifications
                .filter((cert: { name?: string | null }) => cert.name?.trim())
                .map(
                  (cert: {
                    name: string;
                    issuer?: string;
                    issueDate?: string;
                    expiryDate?: string;
                    credentialId?: string;
                    credentialUrl?: string;
                  }) => ({
                    name: cert.name.trim(),
                    issuer: cert.issuer?.trim(),
                    issueDate: parseDate(cert.issueDate),
                    expiryDate: parseDate(cert.expiryDate),
                    credentialId: cert.credentialId?.trim(),
                    credentialUrl: cert.credentialUrl?.trim(),
                  })
                ),
            }
          : undefined,
      },
      include: {
        experience: true,
        education: true,
        certifications: true,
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
