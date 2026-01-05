import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService) {}

  async create(data: {
    email: string;
    passwordHash: string;
    fullName: string;
    companyId?: string;
  }) {
    // If no company, create a default one
    let companyId = data.companyId;
    if (!companyId) {
      const company = await this.prisma.company.create({
        data: {
          name: `${data.fullName}'s Company`,
          slug: `company-${Date.now()}`,
        },
      });
      companyId = company.id;
    }

    return this.prisma.user.create({
      data: {
        email: data.email,
        passwordHash: data.passwordHash,
        fullName: data.fullName,
        companyId,
      },
    });
  }

  async findByEmail(email: string) {
    return this.prisma.user.findUnique({ where: { email } });
  }

  async findById(id: string) {
    return this.prisma.user.findUnique({
      where: { id },
      include: { company: true },
    });
  }

  async findByCompany(companyId: string) {
    return this.prisma.user.findMany({
      where: { companyId },
      orderBy: { createdAt: "desc" },
    });
  }
}
