import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  Query,
  UseGuards,
  Req,
} from "@nestjs/common";
import { JobsService } from "./jobs.service";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { JobStatus } from "@prisma/client";

@Controller("jobs")
@UseGuards(JwtAuthGuard)
export class JobsController {
  constructor(private jobsService: JobsService) {}

  @Post()
  async create(
    @Req() req: { user: { id: string; companyId: string } },
    @Body()
    body: {
      title: string;
      description: string;
      location: string;
      employmentType?: string;
      salaryMin?: number;
      salaryMax?: number;
      department?: string;
      requirements?: string[];
      benefits?: string[];
    }
  ) {
    const job = await this.jobsService.create({
      ...body,
      companyId: req.user.companyId,
      createdById: req.user.id,
    });
    return { success: true, data: job };
  }

  @Get()
  async findAll(
    @Req() req: { user: { companyId: string } },
    @Query("status") status?: JobStatus
  ) {
    const jobs = await this.jobsService.findAll(req.user.companyId, status);
    return { success: true, data: jobs };
  }

  @Get(":id")
  async findOne(@Param("id") id: string) {
    const job = await this.jobsService.findById(id);
    return { success: true, data: job };
  }

  @Patch(":id")
  async update(
    @Param("id") id: string,
    @Body()
    body: {
      title?: string;
      description?: string;
      location?: string;
      status?: JobStatus;
      salaryMin?: number;
      salaryMax?: number;
    }
  ) {
    const job = await this.jobsService.update(id, body);
    return { success: true, data: job };
  }

  @Post(":id/publish")
  async publish(@Param("id") id: string) {
    const job = await this.jobsService.publish(id);
    return { success: true, data: job };
  }

  @Post(":id/archive")
  async archive(@Param("id") id: string) {
    const job = await this.jobsService.archive(id);
    return { success: true, data: job };
  }
}
