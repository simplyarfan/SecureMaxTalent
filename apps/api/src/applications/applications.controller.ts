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
import { ApplicationsService } from "./applications.service";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { ApplicationStatus, ApplicationSource } from "@prisma/client";

@Controller("applications")
@UseGuards(JwtAuthGuard)
export class ApplicationsController {
  constructor(private applicationsService: ApplicationsService) {}

  @Post()
  async create(
    @Body()
    body: {
      jobId: string;
      candidateId: string;
      source?: ApplicationSource;
      coverLetter?: string;
    }
  ) {
    const application = await this.applicationsService.create(body);
    return { success: true, data: application };
  }

  @Get()
  async findByJob(
    @Query("jobId") jobId: string,
    @Query("status") status?: ApplicationStatus
  ) {
    const applications = await this.applicationsService.findByJob(
      jobId,
      status
    );
    return { success: true, data: applications };
  }

  @Get("stats")
  async getStats(@Req() req: { user: { companyId: string } }) {
    const stats = await this.applicationsService.getStats(req.user.companyId);
    return { success: true, data: stats };
  }

  @Get(":id")
  async findOne(@Param("id") id: string) {
    const application = await this.applicationsService.findById(id);
    return { success: true, data: application };
  }

  @Patch(":id/status")
  async updateStatus(
    @Param("id") id: string,
    @Req() req: { user: { id: string } },
    @Body() body: { status: ApplicationStatus }
  ) {
    const application = await this.applicationsService.updateStatus(
      id,
      body.status,
      req.user.id
    );
    return { success: true, data: application };
  }

  @Post(":id/notes")
  async addNote(
    @Param("id") id: string,
    @Req() req: { user: { id: string } },
    @Body() body: { content: string; isPrivate?: boolean }
  ) {
    const note = await this.applicationsService.addNote({
      applicationId: id,
      userId: req.user.id,
      content: body.content,
      isPrivate: body.isPrivate,
    });
    return { success: true, data: note };
  }
}
