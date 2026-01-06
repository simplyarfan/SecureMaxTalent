import { Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { CandidateQueryDto } from "./dto";

/**
 * Pagination result interface
 */
interface PaginationResult<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
}

/**
 * Candidates Service
 *
 * Enterprise-grade service for candidate management with:
 * - Pagination support
 * - Transaction-based operations
 * - Audit logging
 * - Optimized queries with selective includes
 */
@Injectable()
export class CandidatesService {
  private readonly logger = new Logger(CandidatesService.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Create a new candidate
   */
  async create(data: {
    email: string;
    fullName: string;
    companyId: string;
    addedById?: string;
    phone?: string;
    location?: string;
    resumeUrl?: string;
    linkedinUrl?: string;
    portfolioUrl?: string;
    skills?: string[];
    experienceYears?: number;
    currentTitle?: string;
    currentCompany?: string;
    source?: string;
    summary?: string;
  }) {
    this.logger.debug(`Creating candidate: ${data.email}`);

    return this.prisma.$transaction(async (tx) => {
      const candidate = await tx.candidate.create({
        data: {
          email: data.email.toLowerCase(),
          fullName: data.fullName,
          companyId: data.companyId,
          addedById: data.addedById,
          phone: data.phone,
          location: data.location,
          resumeUrl: data.resumeUrl,
          linkedinUrl: data.linkedinUrl,
          portfolioUrl: data.portfolioUrl,
          skills: data.skills || [],
          experienceYears: data.experienceYears,
          currentTitle: data.currentTitle,
          currentCompany: data.currentCompany,
          source: data.source,
          summary: data.summary,
        },
        include: {
          addedBy: {
            select: { id: true, fullName: true },
          },
        },
      });

      // Log activity
      await tx.activity.create({
        data: {
          entityType: "candidate",
          entityId: candidate.id,
          action: "CANDIDATE_CREATED",
          userId: data.addedById,
          metadata: {
            email: data.email,
            fullName: data.fullName,
            source: data.source,
          },
        },
      });

      return candidate;
    });
  }

  /**
   * Find all candidates for a company with pagination and filtering
   */
  async findAll(
    companyId: string,
    query: CandidateQueryDto
  ): Promise<PaginationResult<Record<string, unknown>>> {
    const {
      page = 1,
      limit = 20,
      search,
      skills,
      minExperience,
      maxExperience,
      isHired,
      sortBy = "createdAt",
      sortDirection = "desc",
    } = query;

    const skip = (page - 1) * limit;

    // Build experience filter properly combining both min and max
    const experienceFilter: Record<string, number> = {};
    if (minExperience !== undefined) {
      experienceFilter.gte = minExperience;
    }
    if (maxExperience !== undefined) {
      experienceFilter.lte = maxExperience;
    }

    // Build where clause
    const where: Record<string, unknown> = {
      companyId,
      ...(isHired !== undefined && { isHired }),
      ...(Object.keys(experienceFilter).length > 0 && {
        experienceYears: experienceFilter,
      }),
      ...(skills?.length && {
        skills: { hasSome: skills },
      }),
      ...(search && {
        OR: [
          { fullName: { contains: search, mode: "insensitive" } },
          { email: { contains: search, mode: "insensitive" } },
          { currentTitle: { contains: search, mode: "insensitive" } },
          { currentCompany: { contains: search, mode: "insensitive" } },
          { location: { contains: search, mode: "insensitive" } },
        ],
      }),
    };

    // Execute count and find in parallel
    const [total, data] = await Promise.all([
      this.prisma.candidate.count({ where }),
      this.prisma.candidate.findMany({
        where,
        skip,
        take: limit,
        orderBy: { [sortBy]: sortDirection },
        select: {
          id: true,
          email: true,
          fullName: true,
          phone: true,
          location: true,
          skills: true,
          experienceYears: true,
          currentTitle: true,
          currentCompany: true,
          resumeUrl: true,
          linkedinUrl: true,
          isHired: true,
          createdAt: true,
          updatedAt: true,
          _count: {
            select: { applications: true },
          },
        },
      }),
    ]);

    const totalPages = Math.ceil(total / limit);

    return {
      data: data as unknown as Record<string, unknown>[],
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    };
  }

  /**
   * Find a candidate by ID with full details
   */
  async findById(id: string) {
    const candidate = await this.prisma.candidate.findUnique({
      where: { id },
      include: {
        company: {
          select: { id: true, name: true },
        },
        addedBy: {
          select: { id: true, fullName: true, email: true },
        },
        applications: {
          include: {
            job: {
              select: {
                id: true,
                title: true,
                department: true,
                status: true,
              },
            },
            _count: {
              select: { interviews: true, notes: true },
            },
          },
          orderBy: { createdAt: "desc" },
          take: 10,
        },
        education: {
          orderBy: { startDate: "desc" },
        },
        experience: {
          orderBy: { startDate: "desc" },
        },
        _count: {
          select: {
            applications: true,
            attachments: true,
          },
        },
      },
    });

    return candidate;
  }

  /**
   * Update a candidate
   */
  async update(
    id: string,
    data: Partial<{
      email: string;
      fullName: string;
      phone: string;
      location: string;
      resumeUrl: string;
      linkedinUrl: string;
      portfolioUrl: string;
      skills: string[];
      experienceYears: number;
      currentTitle: string;
      currentCompany: string;
      summary: string;
      isHired: boolean;
    }>
  ) {
    this.logger.debug(`Updating candidate: ${id}`);

    return this.prisma.candidate.update({
      where: { id },
      data: {
        ...data,
        ...(data.email && { email: data.email.toLowerCase() }),
      },
      include: {
        addedBy: {
          select: { id: true, fullName: true },
        },
        _count: {
          select: { applications: true },
        },
      },
    });
  }

  /**
   * Delete a candidate
   */
  async remove(id: string) {
    this.logger.log(`Deleting candidate: ${id}`);

    return this.prisma.$transaction(async (tx) => {
      // Delete related activities
      await tx.activity.deleteMany({
        where: { entityType: "candidate", entityId: id },
      });

      // Delete the candidate (cascade will handle related records)
      return tx.candidate.delete({
        where: { id },
      });
    });
  }

  /**
   * Get candidate statistics for a company
   */
  async getStats(companyId: string) {
    const [
      total,
      hired,
      addedThisMonth,
      bySource,
      recentCandidates,
    ] = await Promise.all([
      this.prisma.candidate.count({ where: { companyId } }),
      this.prisma.candidate.count({ where: { companyId, isHired: true } }),
      this.prisma.candidate.count({
        where: {
          companyId,
          createdAt: {
            gte: new Date(new Date().setDate(1)), // First day of current month
          },
        },
      }),
      this.prisma.candidate.groupBy({
        by: ["source"],
        where: { companyId, source: { not: null } },
        _count: true,
      }),
      this.prisma.candidate.findMany({
        where: { companyId },
        orderBy: { createdAt: "desc" },
        take: 5,
        select: {
          id: true,
          fullName: true,
          email: true,
          currentTitle: true,
          createdAt: true,
          _count: {
            select: { applications: true },
          },
        },
      }),
    ]);

    return {
      total,
      hired,
      addedThisMonth,
      hireRate: total > 0 ? Math.round((hired / total) * 100 * 100) / 100 : 0,
      bySource: bySource.reduce(
        (acc, item) => ({
          ...acc,
          [item.source || "unknown"]: item._count,
        }),
        {} as Record<string, number>
      ),
      recentCandidates,
    };
  }
}
