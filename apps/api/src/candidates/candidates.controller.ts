import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  Query,
  UseGuards,
  Req,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
  Logger,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { CandidatesService } from "./candidates.service";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { CreateCandidateDto, UpdateCandidateDto, CandidateQueryDto } from "./dto";

/**
 * Authenticated request with user context
 */
interface AuthenticatedRequest {
  user: {
    id: string;
    email: string;
    role: string;
    companyId: string;
  };
}

/**
 * Candidates Controller
 *
 * Enterprise-grade candidate management with:
 * - Company isolation (users can only access their company's candidates)
 * - Role-based access control
 * - Comprehensive validation
 * - Audit logging
 * - Pagination support
 */
@Controller("candidates")
@UseGuards(JwtAuthGuard)
export class CandidatesController {
  private readonly logger = new Logger(CandidatesController.name);

  constructor(private readonly candidatesService: CandidatesService) {}

  /**
   * Create a new candidate
   *
   * @security Requires authentication
   * @security Candidate is created within user's company
   */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Req() req: AuthenticatedRequest,
    @Body() dto: CreateCandidateDto
  ) {
    this.logger.log(`Creating candidate: ${dto.email} for company: ${req.user.companyId}`);

    const candidate = await this.candidatesService.create({
      ...dto,
      companyId: req.user.companyId,
      addedById: req.user.id,
    });

    this.logger.log(`Candidate created: ${candidate.id}`);

    return {
      success: true,
      data: candidate,
    };
  }

  /**
   * Get all candidates for the user's company
   *
   * @security Requires authentication
   * @security Only returns candidates from user's company
   */
  @Get()
  async findAll(
    @Req() req: AuthenticatedRequest,
    @Query() query: CandidateQueryDto
  ) {
    this.logger.debug(`Fetching candidates for company: ${req.user.companyId}`);

    const result = await this.candidatesService.findAll(
      req.user.companyId,
      query
    );

    return {
      success: true,
      data: result.data,
      pagination: result.pagination,
    };
  }

  /**
   * Get a specific candidate by ID
   *
   * @security Requires authentication
   * @security Verifies candidate belongs to user's company
   */
  @Get(":id")
  async findOne(
    @Param("id", ParseUUIDPipe) id: string,
    @Req() req: AuthenticatedRequest
  ) {
    this.logger.debug(`Fetching candidate: ${id}`);

    const candidate = await this.candidatesService.findById(id);

    if (!candidate) {
      throw new NotFoundException({
        code: "RES_CANDIDATE_NOT_FOUND",
        message: "Candidate not found",
        userMessage: "The candidate you are looking for does not exist.",
      });
    }

    // SECURITY: Verify company ownership
    if (candidate.companyId !== req.user.companyId) {
      this.logger.warn(
        `Unauthorized access attempt: User ${req.user.id} tried to access candidate ${id} from different company`
      );
      throw new ForbiddenException({
        code: "AUTH_COMPANY_MISMATCH",
        message: "Access denied",
        userMessage: "You do not have access to this candidate.",
      });
    }

    return {
      success: true,
      data: candidate,
    };
  }

  /**
   * Update a candidate
   *
   * @security Requires authentication
   * @security Verifies candidate belongs to user's company
   */
  @Patch(":id")
  async update(
    @Param("id", ParseUUIDPipe) id: string,
    @Req() req: AuthenticatedRequest,
    @Body() dto: UpdateCandidateDto
  ) {
    this.logger.log(`Updating candidate: ${id}`);

    // First verify the candidate exists and belongs to user's company
    const existingCandidate = await this.candidatesService.findById(id);

    if (!existingCandidate) {
      throw new NotFoundException({
        code: "RES_CANDIDATE_NOT_FOUND",
        message: "Candidate not found",
        userMessage: "The candidate you are trying to update does not exist.",
      });
    }

    // SECURITY: Verify company ownership
    if (existingCandidate.companyId !== req.user.companyId) {
      this.logger.warn(
        `Unauthorized update attempt: User ${req.user.id} tried to update candidate ${id} from different company`
      );
      throw new ForbiddenException({
        code: "AUTH_COMPANY_MISMATCH",
        message: "Access denied",
        userMessage: "You do not have permission to update this candidate.",
      });
    }

    const candidate = await this.candidatesService.update(id, dto);

    this.logger.log(`Candidate updated: ${id}`);

    return {
      success: true,
      data: candidate,
    };
  }

  /**
   * Delete a candidate
   *
   * @security Requires authentication
   * @security Verifies candidate belongs to user's company
   * @security Only ADMIN role can delete candidates
   */
  @Delete(":id")
  @HttpCode(HttpStatus.OK)
  async remove(
    @Param("id", ParseUUIDPipe) id: string,
    @Req() req: AuthenticatedRequest
  ) {
    this.logger.log(`Deleting candidate: ${id}`);

    // Check role - only admins can delete
    if (req.user.role !== "ADMIN") {
      throw new ForbiddenException({
        code: "AUTH_INSUFFICIENT_ROLE",
        message: "Insufficient permissions",
        userMessage: "Only administrators can delete candidates.",
      });
    }

    // Verify the candidate exists and belongs to user's company
    const existingCandidate = await this.candidatesService.findById(id);

    if (!existingCandidate) {
      throw new NotFoundException({
        code: "RES_CANDIDATE_NOT_FOUND",
        message: "Candidate not found",
        userMessage: "The candidate you are trying to delete does not exist.",
      });
    }

    // SECURITY: Verify company ownership
    if (existingCandidate.companyId !== req.user.companyId) {
      this.logger.warn(
        `Unauthorized delete attempt: User ${req.user.id} tried to delete candidate ${id} from different company`
      );
      throw new ForbiddenException({
        code: "AUTH_COMPANY_MISMATCH",
        message: "Access denied",
        userMessage: "You do not have permission to delete this candidate.",
      });
    }

    await this.candidatesService.remove(id);

    this.logger.log(`Candidate deleted: ${id}`);

    return {
      success: true,
      message: "Candidate deleted successfully",
    };
  }

  /**
   * Get candidate statistics for the company
   *
   * @security Requires authentication
   * @security Only returns stats for user's company
   */
  @Get("stats/overview")
  async getStats(@Req() req: AuthenticatedRequest) {
    this.logger.debug(`Fetching candidate stats for company: ${req.user.companyId}`);

    const stats = await this.candidatesService.getStats(req.user.companyId);

    return {
      success: true,
      data: stats,
    };
  }

  /**
   * Parse CV/Resume using AI
   *
   * @security Requires authentication
   * @security Rate limited to 10 requests per minute per user
   * @security Prevents AI service abuse and excessive API costs
   *
   * This endpoint accepts a CV file or text and extracts structured data
   * using AI services (e.g., HuggingFace, Groq). Heavy rate limiting
   * prevents abuse and controls API costs.
   */
  @Post("parse-cv")
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60000 } }) // 10 requests per minute (60 seconds = 60000ms)
  async parseCV(
    @Req() req: AuthenticatedRequest,
    @Body() dto: { cvText?: string; cvUrl?: string }
  ) {
    this.logger.log(
      `CV parsing request from user: ${req.user.id}, company: ${req.user.companyId}`
    );

    // TODO: Implement CV parsing logic with AI service
    // This is a placeholder for the actual implementation
    // The rate limiting is already in place to prevent abuse

    this.logger.warn("CV parsing endpoint called but not yet implemented");

    return {
      success: false,
      error: "CV parsing feature is not yet implemented",
      message: "This feature is under development. Please check back later.",
    };
  }
}
