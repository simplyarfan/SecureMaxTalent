import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { ApplicationStatus, ApplicationSource } from "@prisma/client";

@Injectable()
export class ApplicationsService {
  constructor(private prisma: PrismaService) {}

  async create(data: {
    jobId: string;
    candidateId: string;
    source?: ApplicationSource;
    coverLetter?: string;
  }) {
    return this.prisma.application.create({
      data: {
        jobId: data.jobId,
        candidateId: data.candidateId,
        source: data.source,
        coverLetter: data.coverLetter,
      },
      include: {
        candidate: true,
        job: true,
      },
    });
  }

  async findByJob(jobId: string, status?: ApplicationStatus) {
    return this.prisma.application.findMany({
      where: {
        jobId,
        ...(status && { status }),
      },
      include: {
        candidate: true,
      },
      orderBy: { createdAt: "desc" },
    });
  }

  async findById(id: string) {
    const application = await this.prisma.application.findUnique({
      where: { id },
      include: {
        candidate: true,
        job: true,
        interviews: {
          include: {
            interviewer: {
              select: { id: true, fullName: true },
            },
          },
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
      },
    });

    if (!application) {
      throw new NotFoundException("Application not found");
    }

    return application;
  }

  async updateStatus(id: string, status: ApplicationStatus, userId: string) {
    const application = await this.prisma.application.update({
      where: { id },
      data: { status },
    });

    // Log activity
    await this.prisma.activity.create({
      data: {
        entityType: "application",
        entityId: id,
        action: `status_changed_to_${status.toLowerCase()}`,
        userId,
        applicationId: id,
        metadata: { newStatus: status },
      },
    });

    return application;
  }

  async addNote(data: {
    applicationId: string;
    userId: string;
    content: string;
    isPrivate?: boolean;
  }) {
    return this.prisma.note.create({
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
  }

  async getStats(companyId: string) {
    const jobs = await this.prisma.job.findMany({
      where: { companyId },
      select: { id: true },
    });

    const jobIds = jobs.map((j) => j.id);

    const [total, byStatus] = await Promise.all([
      this.prisma.application.count({
        where: { jobId: { in: jobIds } },
      }),
      this.prisma.application.groupBy({
        by: ["status"],
        where: { jobId: { in: jobIds } },
        _count: true,
      }),
    ]);

    return {
      total,
      byStatus: byStatus.reduce(
        (acc, item) => ({
          ...acc,
          [item.status]: item._count,
        }),
        {}
      ),
    };
  }
}
