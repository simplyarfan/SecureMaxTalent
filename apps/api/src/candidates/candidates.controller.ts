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
import { CandidatesService } from "./candidates.service";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";

@Controller("candidates")
@UseGuards(JwtAuthGuard)
export class CandidatesController {
  constructor(private candidatesService: CandidatesService) {}

  @Post()
  async create(
    @Req() req: { user: { companyId: string } },
    @Body()
    body: {
      email: string;
      fullName: string;
      phone?: string;
      location?: string;
      resumeUrl?: string;
      linkedinUrl?: string;
      skills?: string[];
      experienceYears?: number;
      source?: string;
    }
  ) {
    const candidate = await this.candidatesService.create({
      ...body,
      companyId: req.user.companyId,
    });
    return { success: true, data: candidate };
  }

  @Get()
  async findAll(
    @Req() req: { user: { companyId: string } },
    @Query("search") search?: string
  ) {
    const candidates = await this.candidatesService.findAll(
      req.user.companyId,
      search
    );
    return { success: true, data: candidates };
  }

  @Get(":id")
  async findOne(@Param("id") id: string) {
    const candidate = await this.candidatesService.findById(id);
    return { success: true, data: candidate };
  }

  @Patch(":id")
  async update(
    @Param("id") id: string,
    @Body()
    body: {
      email?: string;
      fullName?: string;
      phone?: string;
      location?: string;
      skills?: string[];
    }
  ) {
    const candidate = await this.candidatesService.update(id, body);
    return { success: true, data: candidate };
  }
}
