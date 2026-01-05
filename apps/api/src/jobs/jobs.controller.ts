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
  BadRequestException,
} from "@nestjs/common";
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
  ApiQuery,
} from "@nestjs/swagger";
import { JobsService } from "./jobs.service";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { CreateJobDto, UpdateJobDto, JobQueryDto } from "./dto";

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
 * Jobs Controller
 *
 * Enterprise-grade job management with:
 * - Company isolation (users can only access their company's jobs)
 * - Role-based access control (only ADMIN/RECRUITER can create/modify)
 * - Comprehensive validation via DTOs
 * - Salary range validation
 * - Audit logging
 * - Pagination support
 */
@ApiTags("Jobs")
@ApiBearerAuth("JWT-auth")
@Controller("jobs")
@UseGuards(JwtAuthGuard)
export class JobsController {
  private readonly logger = new Logger(JobsController.name);

  constructor(private readonly jobsService: JobsService) {}

  /**
   * Create a new job posting
   *
   * @security Requires authentication
   * @security Only ADMIN and RECRUITER roles can create jobs
   * @security Job is created within user's company
   */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: "Create a new job posting",
    description: "Creates a new job posting for the authenticated user's company. Only ADMIN and RECRUITER roles can create jobs.",
  })
  @ApiResponse({ status: 201, description: "Job created successfully" })
  @ApiResponse({ status: 400, description: "Invalid salary range or validation error" })
  @ApiResponse({ status: 401, description: "Unauthorized - Invalid or missing JWT token" })
  @ApiResponse({ status: 403, description: "Forbidden - Insufficient permissions" })
  async create(
    @Req() req: AuthenticatedRequest,
    @Body() dto: CreateJobDto
  ) {
    this.logger.log(`Creating job: ${dto.title} for company: ${req.user.companyId}`);

    // Role check - only ADMIN and RECRUITER can create jobs
    if (!["ADMIN", "RECRUITER"].includes(req.user.role)) {
      this.logger.warn(
        `Unauthorized job creation attempt by user ${req.user.id} with role ${req.user.role}`
      );
      throw new ForbiddenException({
        code: "AUTH_INSUFFICIENT_ROLE",
        message: "Insufficient permissions",
        userMessage: "Only administrators and recruiters can create job postings.",
      });
    }

    // Validate salary range
    if (dto.salaryMin !== undefined && dto.salaryMax !== undefined) {
      if (dto.salaryMin > dto.salaryMax) {
        throw new BadRequestException({
          code: "VAL_SALARY_RANGE",
          message: "Invalid salary range",
          userMessage: "Minimum salary cannot exceed maximum salary.",
        });
      }
    }

    const job = await this.jobsService.create({
      ...dto,
      companyId: req.user.companyId,
      createdById: req.user.id,
    });

    this.logger.log(`Job created: ${job.id} by user: ${req.user.id}`);

    return {
      success: true,
      data: job,
    };
  }

  /**
   * Get all jobs for the user's company
   *
   * @security Requires authentication
   * @security Only returns jobs from user's company
   */
  @Get()
  async findAll(
    @Req() req: AuthenticatedRequest,
    @Query() query: JobQueryDto
  ) {
    this.logger.debug(`Fetching jobs for company: ${req.user.companyId}`);

    const result = await this.jobsService.findAll(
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
   * Get a specific job by ID
   *
   * @security Requires authentication
   * @security Verifies job belongs to user's company
   */
  @Get(":id")
  async findOne(
    @Param("id", ParseUUIDPipe) id: string,
    @Req() req: AuthenticatedRequest
  ) {
    this.logger.debug(`Fetching job: ${id}`);

    const job = await this.jobsService.findById(id);

    if (!job) {
      throw new NotFoundException({
        code: "RES_JOB_NOT_FOUND",
        message: "Job not found",
        userMessage: "The job posting you are looking for does not exist.",
      });
    }

    // SECURITY: Verify company ownership
    if (job.companyId !== req.user.companyId) {
      this.logger.warn(
        `Unauthorized access attempt: User ${req.user.id} tried to access job ${id} from different company`
      );
      throw new ForbiddenException({
        code: "AUTH_COMPANY_MISMATCH",
        message: "Access denied",
        userMessage: "You do not have access to this job posting.",
      });
    }

    return {
      success: true,
      data: job,
    };
  }

  /**
   * Update a job posting
   *
   * @security Requires authentication
   * @security Verifies job belongs to user's company
   * @security Only ADMIN and RECRUITER roles can update jobs
   */
  @Patch(":id")
  async update(
    @Param("id", ParseUUIDPipe) id: string,
    @Req() req: AuthenticatedRequest,
    @Body() dto: UpdateJobDto
  ) {
    this.logger.log(`Updating job: ${id}`);

    // Role check
    if (!["ADMIN", "RECRUITER"].includes(req.user.role)) {
      this.logger.warn(
        `Unauthorized job update attempt by user ${req.user.id} with role ${req.user.role}`
      );
      throw new ForbiddenException({
        code: "AUTH_INSUFFICIENT_ROLE",
        message: "Insufficient permissions",
        userMessage: "Only administrators and recruiters can update job postings.",
      });
    }

    // Verify the job exists and belongs to user's company
    const existingJob = await this.jobsService.findById(id);

    if (!existingJob) {
      throw new NotFoundException({
        code: "RES_JOB_NOT_FOUND",
        message: "Job not found",
        userMessage: "The job posting you are trying to update does not exist.",
      });
    }

    // SECURITY: Verify company ownership
    if (existingJob.companyId !== req.user.companyId) {
      this.logger.warn(
        `Unauthorized update attempt: User ${req.user.id} tried to update job ${id} from different company`
      );
      throw new ForbiddenException({
        code: "AUTH_COMPANY_MISMATCH",
        message: "Access denied",
        userMessage: "You do not have permission to update this job posting.",
      });
    }

    // Validate salary range if both provided
    const salaryMin = dto.salaryMin ?? existingJob.salaryMin;
    const salaryMax = dto.salaryMax ?? existingJob.salaryMax;
    if (salaryMin !== null && salaryMax !== null && salaryMin > salaryMax) {
      throw new BadRequestException({
        code: "VAL_SALARY_RANGE",
        message: "Invalid salary range",
        userMessage: "Minimum salary cannot exceed maximum salary.",
      });
    }

    const job = await this.jobsService.update(id, dto);

    this.logger.log(`Job updated: ${id} by user: ${req.user.id}`);

    return {
      success: true,
      data: job,
    };
  }

  /**
   * Publish a job (set status to ACTIVE)
   *
   * @security Requires authentication
   * @security Verifies job belongs to user's company
   * @security Only ADMIN and RECRUITER roles can publish jobs
   */
  @Post(":id/publish")
  @HttpCode(HttpStatus.OK)
  async publish(
    @Param("id", ParseUUIDPipe) id: string,
    @Req() req: AuthenticatedRequest
  ) {
    this.logger.log(`Publishing job: ${id}`);

    // Role check
    if (!["ADMIN", "RECRUITER"].includes(req.user.role)) {
      throw new ForbiddenException({
        code: "AUTH_INSUFFICIENT_ROLE",
        message: "Insufficient permissions",
        userMessage: "Only administrators and recruiters can publish job postings.",
      });
    }

    // Verify the job exists and belongs to user's company
    const existingJob = await this.jobsService.findById(id);

    if (!existingJob) {
      throw new NotFoundException({
        code: "RES_JOB_NOT_FOUND",
        message: "Job not found",
        userMessage: "The job posting you are trying to publish does not exist.",
      });
    }

    // SECURITY: Verify company ownership
    if (existingJob.companyId !== req.user.companyId) {
      this.logger.warn(
        `Unauthorized publish attempt: User ${req.user.id} tried to publish job ${id} from different company`
      );
      throw new ForbiddenException({
        code: "AUTH_COMPANY_MISMATCH",
        message: "Access denied",
        userMessage: "You do not have permission to publish this job posting.",
      });
    }

    // Validate job can be published (must have required fields)
    if (!existingJob.title || !existingJob.description || !existingJob.location) {
      throw new BadRequestException({
        code: "BIZ_JOB_INCOMPLETE",
        message: "Job is incomplete",
        userMessage: "Please complete all required fields before publishing.",
      });
    }

    const job = await this.jobsService.publish(id);

    this.logger.log(`Job published: ${id} by user: ${req.user.id}`);

    return {
      success: true,
      data: job,
      message: "Job published successfully",
    };
  }

  /**
   * Archive a job (set status to ARCHIVED)
   *
   * @security Requires authentication
   * @security Verifies job belongs to user's company
   * @security Only ADMIN and RECRUITER roles can archive jobs
   */
  @Post(":id/archive")
  @HttpCode(HttpStatus.OK)
  async archive(
    @Param("id", ParseUUIDPipe) id: string,
    @Req() req: AuthenticatedRequest
  ) {
    this.logger.log(`Archiving job: ${id}`);

    // Role check
    if (!["ADMIN", "RECRUITER"].includes(req.user.role)) {
      throw new ForbiddenException({
        code: "AUTH_INSUFFICIENT_ROLE",
        message: "Insufficient permissions",
        userMessage: "Only administrators and recruiters can archive job postings.",
      });
    }

    // Verify the job exists and belongs to user's company
    const existingJob = await this.jobsService.findById(id);

    if (!existingJob) {
      throw new NotFoundException({
        code: "RES_JOB_NOT_FOUND",
        message: "Job not found",
        userMessage: "The job posting you are trying to archive does not exist.",
      });
    }

    // SECURITY: Verify company ownership
    if (existingJob.companyId !== req.user.companyId) {
      this.logger.warn(
        `Unauthorized archive attempt: User ${req.user.id} tried to archive job ${id} from different company`
      );
      throw new ForbiddenException({
        code: "AUTH_COMPANY_MISMATCH",
        message: "Access denied",
        userMessage: "You do not have permission to archive this job posting.",
      });
    }

    const job = await this.jobsService.archive(id);

    this.logger.log(`Job archived: ${id} by user: ${req.user.id}`);

    return {
      success: true,
      data: job,
      message: "Job archived successfully",
    };
  }

  /**
   * Delete a job posting
   *
   * @security Requires authentication
   * @security Verifies job belongs to user's company
   * @security Only ADMIN role can delete jobs
   */
  @Delete(":id")
  @HttpCode(HttpStatus.OK)
  async remove(
    @Param("id", ParseUUIDPipe) id: string,
    @Req() req: AuthenticatedRequest
  ) {
    this.logger.log(`Deleting job: ${id}`);

    // Only admins can delete
    if (req.user.role !== "ADMIN") {
      throw new ForbiddenException({
        code: "AUTH_INSUFFICIENT_ROLE",
        message: "Insufficient permissions",
        userMessage: "Only administrators can delete job postings.",
      });
    }

    // Verify the job exists and belongs to user's company
    const existingJob = await this.jobsService.findById(id);

    if (!existingJob) {
      throw new NotFoundException({
        code: "RES_JOB_NOT_FOUND",
        message: "Job not found",
        userMessage: "The job posting you are trying to delete does not exist.",
      });
    }

    // SECURITY: Verify company ownership
    if (existingJob.companyId !== req.user.companyId) {
      this.logger.warn(
        `Unauthorized delete attempt: User ${req.user.id} tried to delete job ${id} from different company`
      );
      throw new ForbiddenException({
        code: "AUTH_COMPANY_MISMATCH",
        message: "Access denied",
        userMessage: "You do not have permission to delete this job posting.",
      });
    }

    await this.jobsService.remove(id);

    this.logger.log(`Job deleted: ${id} by user: ${req.user.id}`);

    return {
      success: true,
      message: "Job deleted successfully",
    };
  }

  /**
   * Get job statistics for the company
   *
   * @security Requires authentication
   * @security Only returns stats for user's company
   */
  @Get("stats/overview")
  async getStats(@Req() req: AuthenticatedRequest) {
    this.logger.debug(`Fetching job stats for company: ${req.user.companyId}`);

    const stats = await this.jobsService.getStats(req.user.companyId);

    return {
      success: true,
      data: stats,
    };
  }
}
