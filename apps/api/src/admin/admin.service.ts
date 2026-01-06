import {
  Injectable,
  Logger,
  NotFoundException,
  ConflictException,
  ForbiddenException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import {
  InviteTeamMemberDto,
  TeamQueryDto,
  MetricsQueryDto,
  UserRole,
} from "./dto";
import * as bcrypt from "bcryptjs";
import * as crypto from "crypto";

const BCRYPT_ROUNDS = 12;

/**
 * Admin Service
 *
 * Handles team management and metrics for company administrators.
 * All operations are company-scoped for multi-tenant isolation.
 */
@Injectable()
export class AdminService {
  private readonly logger = new Logger(AdminService.name);

  constructor(private prisma: PrismaService) {}

  // =============================================
  // Team Management
  // =============================================

  /**
   * Get all team members for a company
   */
  async getTeamMembers(companyId: string, query: TeamQueryDto) {
    const { page = 1, limit = 20, search, role, isActive } = query;
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {
      companyId,
      ...(role && { role }),
      ...(isActive !== undefined && { isActive }),
      ...(search && {
        OR: [
          { fullName: { contains: search, mode: "insensitive" } },
          { email: { contains: search, mode: "insensitive" } },
        ],
      }),
    };

    const [total, data] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          email: true,
          fullName: true,
          role: true,
          isActive: true,
          avatarUrl: true,
          createdAt: true,
          updatedAt: true,
          _count: {
            select: {
              createdJobs: true,
              addedCandidates: true,
            },
          },
        },
      }),
    ]);

    const totalPages = Math.ceil(total / limit);

    return {
      data,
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
   * Get a single team member by ID
   */
  async getTeamMember(companyId: string, userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        isActive: true,
        avatarUrl: true,
        createdAt: true,
        updatedAt: true,
        _count: {
          select: {
            createdJobs: true,
            addedCandidates: true,
          },
        },
      },
    });

    if (!user) {
      throw new NotFoundException("User not found");
    }

    // Verify company ownership via separate query
    const fullUser = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { companyId: true },
    });

    if (fullUser?.companyId !== companyId) {
      throw new ForbiddenException("Access denied");
    }

    return user;
  }

  /**
   * Invite a new team member
   * Creates user with temporary password and sends invite email
   */
  async inviteTeamMember(
    companyId: string,
    invitedById: string,
    dto: InviteTeamMemberDto
  ) {
    this.logger.log(`Inviting team member: ${dto.email}`);

    // Check if email already exists
    const existingUser = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });

    if (existingUser) {
      throw new ConflictException("A user with this email already exists");
    }

    // Generate temporary password
    const tempPassword = crypto.randomBytes(16).toString("hex");
    const passwordHash = await bcrypt.hash(tempPassword, BCRYPT_ROUNDS);

    // Create user
    const user = await this.prisma.$transaction(async (tx) => {
      const newUser = await tx.user.create({
        data: {
          email: dto.email,
          fullName: dto.fullName,
          role: dto.role,
          passwordHash,
          companyId,
          isActive: true,
          emailVerified: false,
        },
        select: {
          id: true,
          email: true,
          fullName: true,
          role: true,
          isActive: true,
          createdAt: true,
        },
      });

      // Log activity
      await tx.activity.create({
        data: {
          entityType: "user",
          entityId: newUser.id,
          action: "USER_INVITED",
          userId: invitedById,
          metadata: {
            email: dto.email,
            role: dto.role,
            invitedBy: invitedById,
          },
        },
      });

      return newUser;
    });

    // TODO: Send invitation email with tempPassword
    // For now, we'll return the temp password for testing
    this.logger.log(`User ${user.id} invited successfully`);

    return {
      user,
      // In production, remove this and send via email
      temporaryPassword: tempPassword,
    };
  }

  /**
   * Update a team member's role
   */
  async updateRole(
    companyId: string,
    updatedById: string,
    userId: string,
    role: UserRole
  ) {
    // Verify user belongs to company
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, companyId: true, role: true },
    });

    if (!user) {
      throw new NotFoundException("User not found");
    }

    if (user.companyId !== companyId) {
      throw new ForbiddenException("Access denied");
    }

    // Prevent self-demotion from ADMIN
    if (userId === updatedById && user.role === "ADMIN" && role !== "ADMIN") {
      throw new ForbiddenException("Cannot demote yourself from ADMIN role");
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const updatedUser = await tx.user.update({
        where: { id: userId },
        data: { role },
        select: {
          id: true,
          email: true,
          fullName: true,
          role: true,
          isActive: true,
        },
      });

      await tx.activity.create({
        data: {
          entityType: "user",
          entityId: userId,
          action: "USER_ROLE_UPDATED",
          userId: updatedById,
          metadata: {
            previousRole: user.role,
            newRole: role,
          },
        },
      });

      return updatedUser;
    });

    this.logger.log(`User ${userId} role updated to ${role}`);
    return updated;
  }

  /**
   * Update a team member's active status
   */
  async updateStatus(
    companyId: string,
    updatedById: string,
    userId: string,
    isActive: boolean
  ) {
    // Verify user belongs to company
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, companyId: true, isActive: true },
    });

    if (!user) {
      throw new NotFoundException("User not found");
    }

    if (user.companyId !== companyId) {
      throw new ForbiddenException("Access denied");
    }

    // Prevent self-deactivation
    if (userId === updatedById && !isActive) {
      throw new ForbiddenException("Cannot deactivate your own account");
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const updatedUser = await tx.user.update({
        where: { id: userId },
        data: { isActive },
        select: {
          id: true,
          email: true,
          fullName: true,
          role: true,
          isActive: true,
        },
      });

      await tx.activity.create({
        data: {
          entityType: "user",
          entityId: userId,
          action: isActive ? "USER_ACTIVATED" : "USER_DEACTIVATED",
          userId: updatedById,
        },
      });

      return updatedUser;
    });

    this.logger.log(`User ${userId} status updated to ${isActive ? "active" : "inactive"}`);
    return updated;
  }

  /**
   * Remove a team member from the company
   */
  async removeTeamMember(
    companyId: string,
    removedById: string,
    userId: string
  ) {
    // Verify user belongs to company
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, companyId: true, email: true },
    });

    if (!user) {
      throw new NotFoundException("User not found");
    }

    if (user.companyId !== companyId) {
      throw new ForbiddenException("Access denied");
    }

    // Prevent self-deletion
    if (userId === removedById) {
      throw new ForbiddenException("Cannot remove your own account");
    }

    await this.prisma.$transaction(async (tx) => {
      // Log activity before deletion
      await tx.activity.create({
        data: {
          entityType: "user",
          entityId: userId,
          action: "USER_REMOVED",
          userId: removedById,
          metadata: {
            removedUserEmail: user.email,
          },
        },
      });

      // Delete user (cascade will handle related records)
      await tx.user.delete({
        where: { id: userId },
      });
    });

    this.logger.log(`User ${userId} removed from company`);
    return { success: true };
  }

  // =============================================
  // Metrics
  // =============================================

  /**
   * Get company overview metrics
   */
  async getOverviewMetrics(companyId: string) {
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const [
      totalUsers,
      activeUsers,
      totalJobs,
      activeJobs,
      totalCandidates,
      totalApplications,
      applicationsThisMonth,
      hiredThisMonth,
      applicationsByStatus,
    ] = await Promise.all([
      this.prisma.user.count({ where: { companyId } }),
      this.prisma.user.count({ where: { companyId, isActive: true } }),
      this.prisma.job.count({ where: { companyId } }),
      this.prisma.job.count({ where: { companyId, status: "ACTIVE" } }),
      this.prisma.candidate.count({ where: { companyId } }),
      this.prisma.application.count({
        where: { job: { companyId } },
      }),
      this.prisma.application.count({
        where: {
          job: { companyId },
          createdAt: { gte: startOfMonth },
        },
      }),
      this.prisma.application.count({
        where: {
          job: { companyId },
          status: "HIRED",
          updatedAt: { gte: startOfMonth },
        },
      }),
      this.prisma.application.groupBy({
        by: ["status"],
        where: { job: { companyId } },
        _count: true,
      }),
    ]);

    const statusCounts = applicationsByStatus.reduce(
      (acc, item) => ({
        ...acc,
        [item.status]: item._count,
      }),
      {} as Record<string, number>
    );

    return {
      team: {
        total: totalUsers,
        active: activeUsers,
      },
      jobs: {
        total: totalJobs,
        active: activeJobs,
      },
      candidates: {
        total: totalCandidates,
      },
      applications: {
        total: totalApplications,
        thisMonth: applicationsThisMonth,
        hiredThisMonth,
        byStatus: statusCounts,
      },
      conversionRate:
        totalApplications > 0
          ? Math.round(((statusCounts["HIRED"] || 0) / totalApplications) * 100 * 100) / 100
          : 0,
    };
  }

  /**
   * Get per-recruiter performance metrics
   */
  async getRecruiterMetrics(companyId: string, query: MetricsQueryDto) {
    const { startDate, endDate, recruiterId } = query;

    const dateFilter: Record<string, unknown> = {};
    if (startDate) {
      dateFilter.gte = new Date(startDate);
    }
    if (endDate) {
      dateFilter.lte = new Date(endDate);
    }

    // Get all recruiters (users who are RECRUITER or ADMIN)
    const recruiters = await this.prisma.user.findMany({
      where: {
        companyId,
        role: { in: ["ADMIN", "RECRUITER"] },
        ...(recruiterId && { id: recruiterId }),
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
        avatarUrl: true,
      },
    });

    // Get metrics for each recruiter
    const recruiterMetrics = await Promise.all(
      recruiters.map(async (recruiter) => {
        const [
          jobsCreated,
          candidatesAdded,
          applicationsProcessed,
          hires,
          avgTimeToHire,
        ] = await Promise.all([
          // Jobs created by this recruiter
          this.prisma.job.count({
            where: {
              companyId,
              createdById: recruiter.id,
              ...(Object.keys(dateFilter).length > 0 && {
                createdAt: dateFilter,
              }),
            },
          }),
          // Candidates added by this recruiter
          this.prisma.candidate.count({
            where: {
              companyId,
              addedById: recruiter.id,
              ...(Object.keys(dateFilter).length > 0 && {
                createdAt: dateFilter,
              }),
            },
          }),
          // Applications on jobs created by this recruiter
          this.prisma.application.count({
            where: {
              job: {
                companyId,
                createdById: recruiter.id,
              },
              ...(Object.keys(dateFilter).length > 0 && {
                createdAt: dateFilter,
              }),
            },
          }),
          // Hires from jobs created by this recruiter
          this.prisma.application.count({
            where: {
              job: {
                companyId,
                createdById: recruiter.id,
              },
              status: "HIRED",
              ...(Object.keys(dateFilter).length > 0 && {
                updatedAt: dateFilter,
              }),
            },
          }),
          // Average time to hire (hired applications)
          this.prisma.application.findMany({
            where: {
              job: {
                companyId,
                createdById: recruiter.id,
              },
              status: "HIRED",
              ...(Object.keys(dateFilter).length > 0 && {
                updatedAt: dateFilter,
              }),
            },
            select: {
              createdAt: true,
              updatedAt: true,
            },
          }),
        ]);

        // Calculate average days to hire
        let avgDaysToHire = 0;
        if (avgTimeToHire.length > 0) {
          const totalDays = avgTimeToHire.reduce((sum, app) => {
            const days =
              (app.updatedAt.getTime() - app.createdAt.getTime()) /
              (1000 * 60 * 60 * 24);
            return sum + days;
          }, 0);
          avgDaysToHire = Math.round((totalDays / avgTimeToHire.length) * 10) / 10;
        }

        return {
          recruiter: {
            id: recruiter.id,
            fullName: recruiter.fullName,
            email: recruiter.email,
            role: recruiter.role,
            avatarUrl: recruiter.avatarUrl,
          },
          metrics: {
            jobsCreated,
            candidatesAdded,
            applicationsProcessed,
            hires,
            avgDaysToHire,
            conversionRate:
              applicationsProcessed > 0
                ? Math.round((hires / applicationsProcessed) * 100 * 100) / 100
                : 0,
          },
        };
      })
    );

    return {
      recruiters: recruiterMetrics,
      period: {
        startDate: startDate || "all-time",
        endDate: endDate || "now",
      },
    };
  }

  /**
   * Get hiring funnel metrics
   */
  async getHiringFunnelMetrics(companyId: string, query: MetricsQueryDto) {
    const { startDate, endDate } = query;

    const dateFilter: Record<string, unknown> = {};
    if (startDate) {
      dateFilter.gte = new Date(startDate);
    }
    if (endDate) {
      dateFilter.lte = new Date(endDate);
    }

    const stages = [
      "NEW",
      "SCREENING",
      "INTERVIEW",
      "ASSESSMENT",
      "OFFER",
      "HIRED",
      "REJECTED",
    ];

    const statusCounts = await this.prisma.application.groupBy({
      by: ["status"],
      where: {
        job: { companyId },
        ...(Object.keys(dateFilter).length > 0 && {
          createdAt: dateFilter,
        }),
      },
      _count: true,
    });

    const funnel = stages.map((stage) => {
      const found = statusCounts.find((s) => s.status === stage);
      return {
        stage,
        count: found?._count || 0,
      };
    });

    const total = funnel.reduce((sum, item) => sum + item.count, 0);

    return {
      funnel: funnel.map((item) => ({
        ...item,
        percentage: total > 0 ? Math.round((item.count / total) * 100 * 10) / 10 : 0,
      })),
      total,
      period: {
        startDate: startDate || "all-time",
        endDate: endDate || "now",
      },
    };
  }
}
