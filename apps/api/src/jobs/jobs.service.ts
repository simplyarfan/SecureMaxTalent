import { Injectable, NotFoundException, Logger } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { JobStatus, EmploymentType, JobVisibility } from "@prisma/client";
import { JobQueryDto } from "./dto";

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
 * Jobs Service
 *
 * Enterprise-grade service for job management with:
 * - Pagination support
 * - Optimized queries with selective includes
 * - Transaction-based operations for data integrity
 * - Comprehensive logging
 */
@Injectable()
export class JobsService {
  private readonly logger = new Logger(JobsService.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Create a new job posting
   */
  async create(data: {
    title: string;
    description: string;
    location: string;
    companyId: string;
    createdById: string;
    employmentType?: string;
    salaryMin?: number;
    salaryMax?: number;
    salaryCurrency?: string;
    department?: string;
    requirements?: string[];
    benefits?: string[];
    requiredSkills?: string[];
    preferredSkills?: string[];
    visibility?: string;
  }) {
    this.logger.debug(`Creating job: ${data.title}`);

    return this.prisma.$transaction(async (tx) => {
      const job = await tx.job.create({
        data: {
          title: data.title,
          description: data.description,
          location: data.location,
          companyId: data.companyId,
          createdById: data.createdById,
          department: data.department,
          salaryMin: data.salaryMin,
          salaryMax: data.salaryMax,
          salaryCurrency: data.salaryCurrency || "USD",
          requirements: data.requirements || [],
          benefits: data.benefits || [],
          requiredSkills: data.requiredSkills || [],
          preferredSkills: data.preferredSkills || [],
        },
        include: {
          createdBy: {
            select: { id: true, fullName: true, email: true },
          },
          _count: {
            select: { applications: true },
          },
        },
      });

      // Log activity
      await tx.activity.create({
        data: {
          entityType: "job",
          entityId: job.id,
          action: "JOB_CREATED",
          userId: data.createdById,
          metadata: {
            title: data.title,
            department: data.department,
          },
        },
      });

      return job;
    });
  }

  /**
   * Find all jobs for a company with pagination and filtering
   */
  async findAll(
    companyId: string,
    query: JobQueryDto
  ): Promise<PaginationResult<Record<string, unknown>>> {
    const {
      page = 1,
      limit = 20,
      search,
      status,
      employmentType,
      department,
      location,
      sortBy = "createdAt",
      sortDirection = "desc",
    } = query;

    const skip = (page - 1) * limit;

    // Build where clause
    const where: Record<string, unknown> = {
      companyId,
      ...(status && { status }),
      ...(employmentType && { employmentType }),
      ...(department && { department: { contains: department, mode: "insensitive" } }),
      ...(location && { location: { contains: location, mode: "insensitive" } }),
      ...(search && {
        OR: [
          { title: { contains: search, mode: "insensitive" } },
          { description: { contains: search, mode: "insensitive" } },
          { department: { contains: search, mode: "insensitive" } },
        ],
      }),
    };

    // Execute count and find in parallel
    const [total, data] = await Promise.all([
      this.prisma.job.count({ where }),
      this.prisma.job.findMany({
        where,
        skip,
        take: limit,
        orderBy: { [sortBy]: sortDirection },
        include: {
          _count: {
            select: { applications: true },
          },
          createdBy: {
            select: { id: true, fullName: true },
          },
        },
      }),
    ]);

    const totalPages = Math.ceil(total / limit);

    return {
      data: data as Record<string, unknown>[],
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
   * Find a job by ID with full details
   */
  async findById(id: string) {
    const job = await this.prisma.job.findUnique({
      where: { id },
      include: {
        company: {
          select: { id: true, name: true, slug: true },
        },
        createdBy: {
          select: { id: true, fullName: true, email: true },
        },
        _count: {
          select: { applications: true },
        },
      },
    });

    return job;
  }

  /**
   * Update a job posting
   */
  async update(
    id: string,
    data: Partial<{
      title: string;
      description: string;
      location: string;
      status: JobStatus;
      employmentType: EmploymentType;
      salaryMin: number;
      salaryMax: number;
      salaryCurrency: string;
      department: string;
      requirements: string[];
      benefits: string[];
      requiredSkills: string[];
      preferredSkills: string[];
      visibility: JobVisibility;
    }>
  ) {
    this.logger.debug(`Updating job: ${id}`);

    return this.prisma.job.update({
      where: { id },
      data,
      include: {
        createdBy: {
          select: { id: true, fullName: true },
        },
        _count: {
          select: { applications: true },
        },
      },
    });
  }

  /**
   * Publish a job (set status to ACTIVE)
   */
  async publish(id: string) {
    this.logger.log(`Publishing job: ${id}`);

    return this.prisma.job.update({
      where: { id },
      data: {
        status: JobStatus.ACTIVE,
        publishedAt: new Date(),
      },
      include: {
        createdBy: {
          select: { id: true, fullName: true },
        },
        _count: {
          select: { applications: true },
        },
      },
    });
  }

  /**
   * Archive a job (set status to ARCHIVED)
   */
  async archive(id: string) {
    this.logger.log(`Archiving job: ${id}`);

    return this.prisma.job.update({
      where: { id },
      data: {
        status: JobStatus.ARCHIVED,
        closedAt: new Date(),
      },
      include: {
        createdBy: {
          select: { id: true, fullName: true },
        },
        _count: {
          select: { applications: true },
        },
      },
    });
  }

  /**
   * Delete a job (soft delete by archiving, or hard delete)
   */
  async remove(id: string) {
    this.logger.log(`Deleting job: ${id}`);

    // Use transaction to clean up related data
    return this.prisma.$transaction(async (tx) => {
      // Delete related activities
      await tx.activity.deleteMany({
        where: { entityType: "job", entityId: id },
      });

      // Delete the job
      return tx.job.delete({
        where: { id },
      });
    });
  }

  /**
   * Get job statistics for a company
   */
  async getStats(companyId: string) {
    const [total, byStatus, recentJobs] = await Promise.all([
      this.prisma.job.count({ where: { companyId } }),
      this.prisma.job.groupBy({
        by: ["status"],
        where: { companyId },
        _count: true,
      }),
      this.prisma.job.findMany({
        where: { companyId },
        orderBy: { createdAt: "desc" },
        take: 5,
        select: {
          id: true,
          title: true,
          status: true,
          createdAt: true,
          _count: {
            select: { applications: true },
          },
        },
      }),
    ]);

    // Calculate applications stats
    const applicationStats = await this.prisma.application.groupBy({
      by: ["status"],
      where: {
        job: { companyId },
      },
      _count: true,
    });

    return {
      total,
      byStatus: byStatus.reduce(
        (acc, item) => ({
          ...acc,
          [item.status]: item._count,
        }),
        {} as Record<string, number>
      ),
      recentJobs,
      applicationStats: applicationStats.reduce(
        (acc, item) => ({
          ...acc,
          [item.status]: item._count,
        }),
        {} as Record<string, number>
      ),
    };
  }
}
