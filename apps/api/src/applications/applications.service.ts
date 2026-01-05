import { Injectable, NotFoundException, Logger } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { ApplicationStatus, ApplicationSource } from "@prisma/client";
import { ApplicationQueryDto } from "./dto";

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
 * Applications Service
 *
 * Enterprise-grade service for application management with:
 * - Pagination support
 * - Transaction-based operations
 * - Audit logging for all state changes
 * - Optimized queries with selective includes
 * - Company isolation helpers
 */
@Injectable()
export class ApplicationsService {
  private readonly logger = new Logger(ApplicationsService.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Get a job by ID (helper for company verification)
   */
  async getJobById(id: string) {
    return this.prisma.job.findUnique({
      where: { id },
      select: { id: true, companyId: true, title: true, status: true },
    });
  }

  /**
   * Get a candidate by ID (helper for company verification)
   */
  async getCandidateById(id: string) {
    return this.prisma.candidate.findUnique({
      where: { id },
      select: { id: true, companyId: true, fullName: true, email: true },
    });
  }

  /**
   * Create a new application
   */
  async create(data: {
    jobId: string;
    candidateId: string;
    source?: ApplicationSource;
    sourceDetail?: string;
    coverLetter?: string;
    expectedSalary?: string;
    noticePeriod?: string;
    resumeUrl?: string;
    resumeFileName?: string;
    addedById?: string;
  }) {
    this.logger.debug(`Creating application for job: ${data.jobId}`);

    return this.prisma.$transaction(async (tx) => {
      // Get candidate snapshot for the application
      const candidate = await tx.candidate.findUnique({
        where: { id: data.candidateId },
        select: {
          fullName: true,
          email: true,
          phone: true,
          location: true,
          skills: true,
          experienceYears: true,
          currentTitle: true,
          currentCompany: true,
        },
      });

      const application = await tx.application.create({
        data: {
          jobId: data.jobId,
          candidateId: data.candidateId,
          source: data.source || ApplicationSource.RECRUITER,
          sourceDetail: data.sourceDetail,
          coverLetter: data.coverLetter,
          expectedSalary: data.expectedSalary,
          noticePeriod: data.noticePeriod,
          resumeUrl: data.resumeUrl,
          resumeFileName: data.resumeFileName,
          addedById: data.addedById,
          profileSnapshot: candidate ?? undefined,
        },
        include: {
          candidate: {
            select: {
              id: true,
              fullName: true,
              email: true,
              phone: true,
              location: true,
            },
          },
          job: {
            select: {
              id: true,
              title: true,
              companyId: true,
            },
          },
        },
      });

      // Log activity
      await tx.activity.create({
        data: {
          entityType: "application",
          entityId: application.id,
          action: "APPLICATION_CREATED",
          userId: data.addedById,
          applicationId: application.id,
          metadata: {
            jobId: data.jobId,
            candidateId: data.candidateId,
            source: data.source,
          },
        },
      });

      return application;
    });
  }

  /**
   * Find all applications for a company with pagination and filtering
   */
  async findAll(
    companyId: string,
    query: ApplicationQueryDto
  ): Promise<PaginationResult<Record<string, unknown>>> {
    const {
      page = 1,
      limit = 20,
      jobId,
      candidateId,
      status,
      source,
      search,
      sortBy = "createdAt",
      sortDirection = "desc",
    } = query;

    const skip = (page - 1) * limit;

    // Build where clause - filter through job's company
    const where: Record<string, unknown> = {
      job: { companyId },
      ...(jobId && { jobId }),
      ...(candidateId && { candidateId }),
      ...(status && { status }),
      ...(source && { source }),
      ...(search && {
        OR: [
          { candidate: { fullName: { contains: search, mode: "insensitive" } } },
          { candidate: { email: { contains: search, mode: "insensitive" } } },
          { job: { title: { contains: search, mode: "insensitive" } } },
        ],
      }),
    };

    // Execute count and find in parallel
    const [total, data] = await Promise.all([
      this.prisma.application.count({ where }),
      this.prisma.application.findMany({
        where,
        skip,
        take: limit,
        orderBy: { [sortBy]: sortDirection },
        include: {
          candidate: {
            select: {
              id: true,
              fullName: true,
              email: true,
              location: true,
              currentTitle: true,
            },
          },
          job: {
            select: {
              id: true,
              title: true,
              department: true,
              companyId: true,
            },
          },
          aiMatchScore: {
            select: {
              overallScore: true,
              overallLabel: true,
            },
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
   * Find applications by job with pagination
   */
  async findByJob(
    jobId: string,
    query: ApplicationQueryDto
  ): Promise<PaginationResult<Record<string, unknown>>> {
    const {
      page = 1,
      limit = 20,
      status,
      source,
      sortBy = "createdAt",
      sortDirection = "desc",
    } = query;

    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {
      jobId,
      ...(status && { status }),
      ...(source && { source }),
    };

    const [total, data] = await Promise.all([
      this.prisma.application.count({ where }),
      this.prisma.application.findMany({
        where,
        skip,
        take: limit,
        orderBy: { [sortBy]: sortDirection },
        include: {
          candidate: {
            select: {
              id: true,
              fullName: true,
              email: true,
              phone: true,
              location: true,
              currentTitle: true,
              experienceYears: true,
            },
          },
          aiMatchScore: {
            select: {
              overallScore: true,
              overallLabel: true,
              skillsScore: true,
              experienceScore: true,
            },
          },
          _count: {
            select: {
              interviews: true,
              notes: true,
            },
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
   * Find an application by ID with full details
   */
  async findById(id: string) {
    const application = await this.prisma.application.findUnique({
      where: { id },
      include: {
        candidate: {
          select: {
            id: true,
            fullName: true,
            email: true,
            phone: true,
            location: true,
            skills: true,
            experienceYears: true,
            currentTitle: true,
            currentCompany: true,
            resumeUrl: true,
            linkedinUrl: true,
            portfolioUrl: true,
          },
        },
        job: {
          select: {
            id: true,
            title: true,
            description: true,
            location: true,
            department: true,
            companyId: true,
            status: true,
            requirements: true,
            requiredSkills: true,
          },
        },
        interviews: {
          include: {
            interviewer: {
              select: { id: true, fullName: true, email: true },
            },
          },
          orderBy: { scheduledAt: "desc" },
        },
        notes: {
          include: {
            user: {
              select: { id: true, fullName: true },
            },
          },
          orderBy: { createdAt: "desc" },
        },
        activities: {
          orderBy: { createdAt: "desc" },
          take: 20,
        },
        aiMatchScore: true,
        offer: true,
      },
    });

    return application;
  }

  /**
   * Update application status with audit logging
   */
  async updateStatus(
    id: string,
    status: ApplicationStatus,
    userId: string,
    rejectedAtStage?: string
  ) {
    this.logger.log(`Updating application ${id} status to ${status}`);

    return this.prisma.$transaction(async (tx) => {
      const updateData: Record<string, unknown> = { status };

      // Set rejection-specific fields
      if (status === ApplicationStatus.REJECTED) {
        updateData.rejectedAt = new Date();
        if (rejectedAtStage) {
          updateData.rejectedAtStage = rejectedAtStage;
        }
      }

      // Set hired-specific fields
      if (status === ApplicationStatus.HIRED) {
        // Also update the candidate
        const application = await tx.application.findUnique({
          where: { id },
          select: { candidateId: true, jobId: true },
        });

        if (application?.candidateId) {
          await tx.candidate.update({
            where: { id: application.candidateId },
            data: {
              isHired: true,
              hiredAt: new Date(),
              hiredJobId: application.jobId,
            },
          });
        }
      }

      const updated = await tx.application.update({
        where: { id },
        data: updateData,
        include: {
          candidate: {
            select: { id: true, fullName: true, email: true },
          },
          job: {
            select: { id: true, title: true, companyId: true },
          },
        },
      });

      // Log activity
      await tx.activity.create({
        data: {
          entityType: "application",
          entityId: id,
          action: `STATUS_CHANGED_TO_${status}`,
          userId,
          applicationId: id,
          metadata: {
            newStatus: status,
            rejectedAtStage,
          },
        },
      });

      return updated;
    });
  }

  /**
   * Add a note to an application
   */
  async addNote(data: {
    applicationId: string;
    userId: string;
    content: string;
    isPrivate?: boolean;
  }) {
    this.logger.debug(`Adding note to application: ${data.applicationId}`);

    return this.prisma.$transaction(async (tx) => {
      const note = await tx.note.create({
        data: {
          applicationId: data.applicationId,
          userId: data.userId,
          content: data.content,
          isPrivate: data.isPrivate || false,
        },
        include: {
          user: {
            select: { id: true, fullName: true },
          },
        },
      });

      // Log activity (only for non-private notes)
      if (!data.isPrivate) {
        await tx.activity.create({
          data: {
            entityType: "application",
            entityId: data.applicationId,
            action: "NOTE_ADDED",
            userId: data.userId,
            applicationId: data.applicationId,
            metadata: {
              noteId: note.id,
            },
          },
        });
      }

      return note;
    });
  }

  /**
   * Delete a note
   */
  async deleteNote(noteId: string) {
    this.logger.debug(`Deleting note: ${noteId}`);

    return this.prisma.note.delete({
      where: { id: noteId },
    });
  }

  /**
   * Get application statistics for a company
   */
  async getStats(companyId: string) {
    // Get all jobs for this company
    const jobs = await this.prisma.job.findMany({
      where: { companyId },
      select: { id: true },
    });

    const jobIds = jobs.map((j) => j.id);

    const [total, byStatus, bySource, recentApplications] = await Promise.all([
      this.prisma.application.count({
        where: { jobId: { in: jobIds } },
      }),
      this.prisma.application.groupBy({
        by: ["status"],
        where: { jobId: { in: jobIds } },
        _count: true,
      }),
      this.prisma.application.groupBy({
        by: ["source"],
        where: { jobId: { in: jobIds } },
        _count: true,
      }),
      this.prisma.application.findMany({
        where: { jobId: { in: jobIds } },
        orderBy: { createdAt: "desc" },
        take: 5,
        include: {
          candidate: {
            select: { id: true, fullName: true },
          },
          job: {
            select: { id: true, title: true },
          },
        },
      }),
    ]);

    // Calculate conversion rates
    const statusCounts = byStatus.reduce(
      (acc, item) => ({
        ...acc,
        [item.status]: item._count,
      }),
      {} as Record<string, number>
    );

    const hired = statusCounts[ApplicationStatus.HIRED] || 0;
    const conversionRate = total > 0 ? (hired / total) * 100 : 0;

    return {
      total,
      byStatus: statusCounts,
      bySource: bySource.reduce(
        (acc, item) => ({
          ...acc,
          [item.source]: item._count,
        }),
        {} as Record<string, number>
      ),
      recentApplications,
      conversionRate: Math.round(conversionRate * 100) / 100,
    };
  }
}
