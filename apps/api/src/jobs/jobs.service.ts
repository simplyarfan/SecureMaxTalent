import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { JobStatus } from "@prisma/client";

@Injectable()
export class JobsService {
  constructor(private prisma: PrismaService) {}

  async create(data: {
    title: string;
    description: string;
    location: string;
    companyId: string;
    createdById: string;
    employmentType?: string;
    salaryMin?: number;
    salaryMax?: number;
    department?: string;
    requirements?: string[];
    benefits?: string[];
  }) {
    return this.prisma.job.create({
      data: {
        title: data.title,
        description: data.description,
        location: data.location,
        companyId: data.companyId,
        createdById: data.createdById,
        department: data.department,
        salaryMin: data.salaryMin,
        salaryMax: data.salaryMax,
        requirements: data.requirements || [],
        benefits: data.benefits || [],
      },
    });
  }

  async findAll(companyId: string, status?: JobStatus) {
    return this.prisma.job.findMany({
      where: {
        companyId,
        ...(status && { status }),
      },
      include: {
        _count: {
          select: { applications: true },
        },
        createdBy: {
          select: { id: true, fullName: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });
  }

  async findById(id: string) {
    const job = await this.prisma.job.findUnique({
      where: { id },
      include: {
        company: true,
        createdBy: {
          select: { id: true, fullName: true },
        },
        applications: {
          include: {
            candidate: true,
          },
        },
        _count: {
          select: { applications: true },
        },
      },
    });

    if (!job) {
      throw new NotFoundException("Job not found");
    }

    return job;
  }

  async update(id: string, data: Partial<{
    title: string;
    description: string;
    location: string;
    status: JobStatus;
    salaryMin: number;
    salaryMax: number;
    department: string;
    requirements: string[];
    benefits: string[];
  }>) {
    return this.prisma.job.update({
      where: { id },
      data,
    });
  }

  async publish(id: string) {
    return this.prisma.job.update({
      where: { id },
      data: {
        status: JobStatus.ACTIVE,
        publishedAt: new Date(),
      },
    });
  }

  async archive(id: string) {
    return this.prisma.job.update({
      where: { id },
      data: {
        status: JobStatus.ARCHIVED,
        closedAt: new Date(),
      },
    });
  }
}
