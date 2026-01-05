import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class CandidatesService {
  constructor(private prisma: PrismaService) {}

  async create(data: {
    email: string;
    fullName: string;
    companyId: string;
    phone?: string;
    location?: string;
    resumeUrl?: string;
    linkedinUrl?: string;
    skills?: string[];
    experienceYears?: number;
    source?: string;
  }) {
    return this.prisma.candidate.create({
      data: {
        email: data.email,
        fullName: data.fullName,
        companyId: data.companyId,
        phone: data.phone,
        location: data.location,
        resumeUrl: data.resumeUrl,
        linkedinUrl: data.linkedinUrl,
        skills: data.skills || [],
        experienceYears: data.experienceYears,
        source: data.source,
      },
    });
  }

  async findAll(companyId: string, search?: string) {
    return this.prisma.candidate.findMany({
      where: {
        companyId,
        ...(search && {
          OR: [
            { fullName: { contains: search, mode: "insensitive" } },
            { email: { contains: search, mode: "insensitive" } },
          ],
        }),
      },
      include: {
        applications: {
          include: {
            job: {
              select: { id: true, title: true },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });
  }

  async findById(id: string) {
    const candidate = await this.prisma.candidate.findUnique({
      where: { id },
      include: {
        applications: {
          include: {
            job: true,
            interviews: true,
            notes: true,
          },
        },
      },
    });

    if (!candidate) {
      throw new NotFoundException("Candidate not found");
    }

    return candidate;
  }

  async update(id: string, data: Partial<{
    email: string;
    fullName: string;
    phone: string;
    location: string;
    resumeUrl: string;
    linkedinUrl: string;
    skills: string[];
    experienceYears: number;
  }>) {
    return this.prisma.candidate.update({
      where: { id },
      data,
    });
  }
}
