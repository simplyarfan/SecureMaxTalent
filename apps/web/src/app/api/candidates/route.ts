import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { callingCodeFor, compactPhone, isInternationalPhone, phoneHint } from "@/lib/phone";
import {
  parsePaginationParams,
  calculateSkip,
  createPaginatedResponse,
} from "@/lib/pagination";
import { cacheAside, cacheDelete, CACHE_KEYS, CACHE_TTL, invalidateCandidateLists } from "@/lib/redis";
import { uploadFile } from "@/lib/onedrive";
import type { ApplicationStatus } from "@prisma/client";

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
    // List filters, applied on the server so they cover every page
    const stage = parseStage(searchParams.get("stage"));
    const origin = searchParams.get("origin"); // "recruiter" | "careers"
    const tagIds = parseIdList(searchParams.get("tags"));
    const communityIds = parseIdList(searchParams.get("communities"));
    const sort = searchParams.get("sort") === "name" || searchParams.get("sort") === "oldest" ? searchParams.get("sort")! : "newest";

    // Parse pagination params
    const paginationParams = parsePaginationParams(searchParams);
    const { page, limit, sortOrder } = paginationParams;
    const skip = calculateSkip(page!, limit!);

    // Build cache key from all filter params
    const cacheKey = `candidates:${companyId}:${page}:${limit}:${sortOrder}:${search || ""}:${status || ""}:${location || ""}:${source || ""}:${jobId || ""}:${includeAnonymous}:${stage || ""}:${origin || ""}:${tagIds.join(",")}:${communityIds.join(",")}:${sort}`;

    const result = await cacheAside(
      cacheKey,
      async () => {
        // Tag and community filters: candidates must match at least one selected value
        const idFilters: string[][] = [];
        if (tagIds.length > 0) {
          const rows = await prisma.candidateTag.findMany({
            where: { tagId: { in: tagIds }, tag: { companyId } },
            select: { candidateId: true },
          });
          idFilters.push(rows.map((r) => r.candidateId));
        }
        if (communityIds.length > 0) {
          const rows = await prisma.communityMember.findMany({
            where: { communityId: { in: communityIds }, community: { companyId } },
            select: { candidateId: true },
          });
          idFilters.push(rows.map((r) => r.candidateId));
        }
        const idIn =
          idFilters.length > 0
            ? idFilters.reduce((acc, ids) => acc.filter((id) => ids.includes(id)))
            : null;

        // Build where clause for registered candidates
        const whereClause = {
          companyId,
          ...(idIn && { id: { in: idIn } }),
          ...(stage && { applications: { some: { status: stage } } }),
          ...(origin === "recruiter" && { addedById: { not: null } }),
          ...(origin === "careers" && { addedById: null }),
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
            orderBy:
              sort === "name"
                ? { fullName: "asc" as const }
                : { createdAt: sort === "oldest" ? ("asc" as const) : sortOrder },
            skip,
            take: limit,
          }),
          // Only fetch guest applicants if we're including anonymous
          includeAnonymous && page === 1 && !idIn && origin !== "recruiter" ? prisma.guestApplicant.findMany({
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

        const guestStage = stage || status;
        if (guestStage) {
          filteredGuestApplicants = filteredGuestApplicants.filter(
            (g) => g.applications.some((app) => app.status === guestStage)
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

        // Applications per stage across the whole company, for the filter sidebar
        const [stageGroups, allCount] = await Promise.all([
          prisma.application.groupBy({
            by: ["status"],
            where: { job: { companyId } },
            _count: { _all: true },
          }),
          prisma.candidate.count({ where: { companyId } }),
        ]);
        const stageCounts = Object.fromEntries(stageGroups.map((g) => [g.status, g._count._all]));

        return {
          ...createPaginatedResponse(allCandidates, total, paginationParams),
          stageCounts,
          allCount,
        };
      },
      CACHE_TTL.SHORT // 1 minute; writes in this app clear it straight away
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

const STAGES: ApplicationStatus[] = ["NEW", "SCREENING", "INTERVIEW", "OFFER", "HIRED", "REJECTED", "WITHDRAWN"];

function parseStage(value: string | null): ApplicationStatus | null {
  return value && (STAGES as string[]).includes(value) ? (value as ApplicationStatus) : null;
}

/** Comma-separated ids from a query parameter, capped to keep queries small. */
function parseIdList(value: string | null): string[] {
  if (!value) return [];
  return value.split(",").map((v) => v.trim()).filter(Boolean).slice(0, 50);
}

const MAX_CV_SIZE = 10 * 1024 * 1024; // 10MB
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_LOCATION_LENGTH = 2;
const CV_MIME_BY_EXTENSION: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

function optionalText(formData: FormData, key: string, maxLength = 300): string | null {
  const value = (formData.get(key) as string | null)?.trim();
  return value ? value.slice(0, maxLength) : null;
}

/**
 * POST /api/candidates - A recruiter adds a candidate by hand.
 *
 * The recruiter types the contact details and attaches the CV. The CV is stored
 * as uploaded; nothing is read or extracted from it. With a jobId, the
 * candidate is also added to that job's pipeline with the CV on the application.
 *
 * Body (FormData): fullName, email, phone (with country code), location, cv,
 * currentTitle?, linkedinUrl?, jobId?
 */
export async function POST(request: Request) {
  try {
    const authUser = await getCurrentUser();
    if (!authUser) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }
    const companyId = authUser.companyId;

    const formData = await request.formData();
    const fullName = optionalText(formData, "fullName", 120);
    const email = optionalText(formData, "email", 200)?.toLowerCase() ?? null;
    const jobId = optionalText(formData, "jobId", 64);
    const cv = formData.get("cv");

    if (!fullName || fullName.length < 2) return badRequest("Full name is required");
    if (!email || !EMAIL_PATTERN.test(email)) return badRequest("A valid email is required");
    const phone = optionalText(formData, "phone", 40);
    if (!phone || !isInternationalPhone(phone)) {
      return badRequest(phone ? phoneHint(callingCodeFor(phone)?.code ?? "") : "A phone number with its country code is required");
    }
    const location = optionalText(formData, "location", 120);
    if (!location || location.length < MIN_LOCATION_LENGTH) return badRequest("Location is required");
    if (!(cv instanceof File) || cv.size === 0) return badRequest("A CV file is required");

    let cvFile: { buffer: Buffer; fileName: string; mimeType: string } | null = null;
    if (cv instanceof File && cv.size > 0) {
      const ext = cv.name.split(".").pop()?.toLowerCase() || "";
      const mimeType = CV_MIME_BY_EXTENSION[ext];
      if (!mimeType) return badRequest("The CV must be a PDF, DOC or DOCX file");
      if (cv.size > MAX_CV_SIZE) return badRequest("The CV must be 10MB or smaller");
      cvFile = {
        buffer: Buffer.from(await cv.arrayBuffer()),
        fileName: cv.name.replace(/[\\/\x00-\x1f]/g, "_").slice(0, 200),
        mimeType,
      };
    }

    if (jobId) {
      const job = await prisma.job.findFirst({ where: { id: jobId, companyId }, select: { id: true } });
      if (!job) return NextResponse.json({ success: false, error: "Job not found" }, { status: 404 });
    }

    const existing = await prisma.candidate.findUnique({
      where: { email_companyId: { email, companyId } },
      select: { id: true },
    });
    if (existing) {
      return NextResponse.json(
        { success: false, error: "A candidate with this email already exists", data: { id: existing.id } },
        { status: 409 }
      );
    }

    // Store the CV before creating records, so a candidate never points at a missing file.
    let upload: Awaited<ReturnType<typeof uploadFile>> | null = null;
    if (cvFile) {
      try {
        const folder = `/Candidates/added-${new Date().toISOString().slice(0, 10)}-${crypto.randomUUID().slice(0, 8)}`;
        const ext = cvFile.fileName.split(".").pop()?.toLowerCase() || "pdf";
        upload = await uploadFile(cvFile.buffer, `cv.${ext}`, folder, cvFile.mimeType);
      } catch (error) {
        console.error("[Add Candidate] CV upload failed:", error instanceof Error ? error.message : error);
        return NextResponse.json(
          { success: false, error: "The CV couldn't be saved to storage. Nothing was created, please try again." },
          { status: 503 }
        );
      }
    }

    const candidate = await prisma.$transaction(async (tx) => {
      const document =
        upload && cvFile
          ? await tx.document.create({
              data: {
                oneDriveId: upload.fileId,
                fileName: cvFile.fileName,
                fileSize: upload.fileSize,
                mimeType: cvFile.mimeType,
                webUrl: upload.webUrl,
                downloadUrl: upload.downloadUrl,
                folderPath: upload.folderPath,
                documentType: "CV",
                uploadedById: authUser.id,
              },
            })
          : null;
      const resumeUrl = document ? `/api/files/${document.id}?view=true` : null;

      const created = await tx.candidate.create({
        data: {
          email,
          fullName,
          phone: compactPhone(phone),
          location,
          currentTitle: optionalText(formData, "currentTitle", 120),
          linkedinUrl: optionalText(formData, "linkedinUrl", 300),
          resumeUrl,
          resumeFileName: cvFile?.fileName ?? null,
          resumeStoragePath: upload?.fileId ?? null,
          source: "Added by recruiter",
          companyId,
          addedById: authUser.id,
          ...(document ? { documents: { connect: { id: document.id } } } : {}),
        },
        include: { addedBy: { select: { id: true, fullName: true, role: true } } },
      });

      if (jobId) {
        const application = await tx.application.create({
          data: {
            jobId,
            candidateId: created.id,
            status: "NEW",
            source: "RECRUITER",
            sourceDetail: `Added by ${authUser.fullName}`,
            addedById: authUser.id,
            resumeUrl,
            resumeFileName: cvFile?.fileName ?? null,
            ...(document ? { documents: { connect: { id: document.id } } } : {}),
          },
        });
        await tx.activity.create({
          data: {
            application: { connect: { id: application.id } },
            user: { connect: { id: authUser.id } },
            action: "CANDIDATE_ADDED",
            entityType: "APPLICATION",
            entityId: application.id,
            metadata: { applicantName: fullName, addedBy: authUser.fullName },
          },
        });
      }

      return created;
    });

    cacheDelete(`jobs:${companyId}:*`).catch(() => {});
    invalidateCandidateLists(companyId).catch(() => {});

    return NextResponse.json({ success: true, data: candidate });
  } catch (error) {
    console.error("Error creating candidate:", error);
    return NextResponse.json({ success: false, error: "Failed to create candidate" }, { status: 500 });
  }
}

function badRequest(error: string) {
  return NextResponse.json({ success: false, error }, { status: 400 });
}
