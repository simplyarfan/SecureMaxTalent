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
import { ApplicationsService } from "./applications.service";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import {
  CreateApplicationDto,
  UpdateStatusDto,
  AddNoteDto,
  ApplicationQueryDto,
  ApplicationStatus,
} from "./dto";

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
 * Applications Controller
 *
 * Enterprise-grade application management with:
 * - Company isolation (users can only access their company's applications)
 * - Role-based access control
 * - Status transition validation
 * - Comprehensive validation via DTOs
 * - Audit logging for all state changes
 * - Pagination support
 */
@Controller("applications")
@UseGuards(JwtAuthGuard)
export class ApplicationsController {
  private readonly logger = new Logger(ApplicationsController.name);

  constructor(private readonly applicationsService: ApplicationsService) {}

  /**
   * Create a new application
   *
   * @security Requires authentication
   * @security Verifies job and candidate belong to user's company
   */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Req() req: AuthenticatedRequest,
    @Body() dto: CreateApplicationDto
  ) {
    this.logger.log(
      `Creating application for job: ${dto.jobId}, candidate: ${dto.candidateId}`
    );

    // Role check - only ADMIN and RECRUITER can create applications
    if (!["ADMIN", "RECRUITER"].includes(req.user.role)) {
      throw new ForbiddenException({
        code: "AUTH_INSUFFICIENT_ROLE",
        message: "Insufficient permissions",
        userMessage: "Only administrators and recruiters can create applications.",
      });
    }

    // Verify job belongs to user's company
    const job = await this.applicationsService.getJobById(dto.jobId);
    if (!job) {
      throw new NotFoundException({
        code: "RES_JOB_NOT_FOUND",
        message: "Job not found",
        userMessage: "The job posting does not exist.",
      });
    }
    if (job.companyId !== req.user.companyId) {
      this.logger.warn(
        `User ${req.user.id} tried to create application for job ${dto.jobId} from different company`
      );
      throw new ForbiddenException({
        code: "AUTH_COMPANY_MISMATCH",
        message: "Access denied",
        userMessage: "You do not have access to this job posting.",
      });
    }

    // Verify candidate belongs to user's company
    const candidate = await this.applicationsService.getCandidateById(dto.candidateId);
    if (!candidate) {
      throw new NotFoundException({
        code: "RES_CANDIDATE_NOT_FOUND",
        message: "Candidate not found",
        userMessage: "The candidate does not exist.",
      });
    }
    if (candidate.companyId !== req.user.companyId) {
      this.logger.warn(
        `User ${req.user.id} tried to create application with candidate ${dto.candidateId} from different company`
      );
      throw new ForbiddenException({
        code: "AUTH_COMPANY_MISMATCH",
        message: "Access denied",
        userMessage: "You do not have access to this candidate.",
      });
    }

    const application = await this.applicationsService.create({
      ...dto,
      addedById: req.user.id,
    });

    this.logger.log(`Application created: ${application.id} by user: ${req.user.id}`);

    return {
      success: true,
      data: application,
    };
  }

  /**
   * Get all applications with filtering
   *
   * @security Requires authentication
   * @security Only returns applications for jobs in user's company
   */
  @Get()
  async findAll(
    @Req() req: AuthenticatedRequest,
    @Query() query: ApplicationQueryDto
  ) {
    this.logger.debug(`Fetching applications for company: ${req.user.companyId}`);

    const result = await this.applicationsService.findAll(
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
   * Get application statistics for the company
   *
   * @security Requires authentication
   * @security Only returns stats for user's company
   */
  @Get("stats")
  async getStats(@Req() req: AuthenticatedRequest) {
    this.logger.debug(`Fetching application stats for company: ${req.user.companyId}`);

    const stats = await this.applicationsService.getStats(req.user.companyId);

    return {
      success: true,
      data: stats,
    };
  }

  /**
   * Get a specific application by ID
   *
   * @security Requires authentication
   * @security Verifies application's job belongs to user's company
   */
  @Get(":id")
  async findOne(
    @Param("id", ParseUUIDPipe) id: string,
    @Req() req: AuthenticatedRequest
  ) {
    this.logger.debug(`Fetching application: ${id}`);

    const application = await this.applicationsService.findById(id);

    if (!application) {
      throw new NotFoundException({
        code: "RES_APPLICATION_NOT_FOUND",
        message: "Application not found",
        userMessage: "The application you are looking for does not exist.",
      });
    }

    // SECURITY: Verify company ownership through job
    if (application.job.companyId !== req.user.companyId) {
      this.logger.warn(
        `Unauthorized access attempt: User ${req.user.id} tried to access application ${id} from different company`
      );
      throw new ForbiddenException({
        code: "AUTH_COMPANY_MISMATCH",
        message: "Access denied",
        userMessage: "You do not have access to this application.",
      });
    }

    return {
      success: true,
      data: application,
    };
  }

  /**
   * Update application status
   *
   * @security Requires authentication
   * @security Verifies application's job belongs to user's company
   * @security Validates status transition rules
   */
  @Patch(":id/status")
  async updateStatus(
    @Param("id", ParseUUIDPipe) id: string,
    @Req() req: AuthenticatedRequest,
    @Body() dto: UpdateStatusDto
  ) {
    this.logger.log(`Updating status for application: ${id} to ${dto.status}`);

    const application = await this.applicationsService.findById(id);

    if (!application) {
      throw new NotFoundException({
        code: "RES_APPLICATION_NOT_FOUND",
        message: "Application not found",
        userMessage: "The application you are trying to update does not exist.",
      });
    }

    // SECURITY: Verify company ownership through job
    if (application.job.companyId !== req.user.companyId) {
      this.logger.warn(
        `Unauthorized status update attempt: User ${req.user.id} tried to update application ${id} from different company`
      );
      throw new ForbiddenException({
        code: "AUTH_COMPANY_MISMATCH",
        message: "Access denied",
        userMessage: "You do not have permission to update this application.",
      });
    }

    // Validate status transition
    const currentStatus = application.status as ApplicationStatus;
    const newStatus = dto.status;

    // Define valid status transitions
    const validTransitions: Record<ApplicationStatus, ApplicationStatus[]> = {
      [ApplicationStatus.NEW]: [
        ApplicationStatus.SCREENING,
        ApplicationStatus.REJECTED,
        ApplicationStatus.WITHDRAWN,
      ],
      [ApplicationStatus.SCREENING]: [
        ApplicationStatus.INTERVIEW,
        ApplicationStatus.REJECTED,
        ApplicationStatus.WITHDRAWN,
      ],
      [ApplicationStatus.INTERVIEW]: [
        ApplicationStatus.OFFER,
        ApplicationStatus.REJECTED,
        ApplicationStatus.WITHDRAWN,
      ],
      [ApplicationStatus.OFFER]: [
        ApplicationStatus.HIRED,
        ApplicationStatus.REJECTED,
        ApplicationStatus.WITHDRAWN,
      ],
      [ApplicationStatus.HIRED]: [
        ApplicationStatus.HIRED_ELSEWHERE,
      ],
      [ApplicationStatus.REJECTED]: [],
      [ApplicationStatus.WITHDRAWN]: [],
      [ApplicationStatus.HIRED_ELSEWHERE]: [],
    };

    if (!validTransitions[currentStatus]?.includes(newStatus)) {
      throw new BadRequestException({
        code: "BIZ_INVALID_STATUS_TRANSITION",
        message: `Cannot transition from ${currentStatus} to ${newStatus}`,
        userMessage: `Cannot change status from "${currentStatus}" to "${newStatus}". This transition is not allowed.`,
      });
    }

    const updated = await this.applicationsService.updateStatus(
      id,
      dto.status,
      req.user.id,
      dto.rejectedAtStage
    );

    this.logger.log(
      `Application status updated: ${id} from ${currentStatus} to ${newStatus} by user: ${req.user.id}`
    );

    return {
      success: true,
      data: updated,
    };
  }

  /**
   * Add a note to an application
   *
   * @security Requires authentication
   * @security Verifies application's job belongs to user's company
   */
  @Post(":id/notes")
  @HttpCode(HttpStatus.CREATED)
  async addNote(
    @Param("id", ParseUUIDPipe) id: string,
    @Req() req: AuthenticatedRequest,
    @Body() dto: AddNoteDto
  ) {
    this.logger.log(`Adding note to application: ${id}`);

    const application = await this.applicationsService.findById(id);

    if (!application) {
      throw new NotFoundException({
        code: "RES_APPLICATION_NOT_FOUND",
        message: "Application not found",
        userMessage: "The application you are trying to add a note to does not exist.",
      });
    }

    // SECURITY: Verify company ownership through job
    if (application.job.companyId !== req.user.companyId) {
      this.logger.warn(
        `Unauthorized note attempt: User ${req.user.id} tried to add note to application ${id} from different company`
      );
      throw new ForbiddenException({
        code: "AUTH_COMPANY_MISMATCH",
        message: "Access denied",
        userMessage: "You do not have permission to add notes to this application.",
      });
    }

    const note = await this.applicationsService.addNote({
      applicationId: id,
      userId: req.user.id,
      content: dto.content,
      isPrivate: dto.isPrivate,
    });

    this.logger.log(`Note added to application: ${id} by user: ${req.user.id}`);

    return {
      success: true,
      data: note,
    };
  }

  /**
   * Get notes for an application
   *
   * @security Requires authentication
   * @security Verifies application's job belongs to user's company
   * @security Private notes only visible to creator
   */
  @Get(":id/notes")
  async getNotes(
    @Param("id", ParseUUIDPipe) id: string,
    @Req() req: AuthenticatedRequest
  ) {
    this.logger.debug(`Fetching notes for application: ${id}`);

    const application = await this.applicationsService.findById(id);

    if (!application) {
      throw new NotFoundException({
        code: "RES_APPLICATION_NOT_FOUND",
        message: "Application not found",
        userMessage: "The application does not exist.",
      });
    }

    // SECURITY: Verify company ownership through job
    if (application.job.companyId !== req.user.companyId) {
      throw new ForbiddenException({
        code: "AUTH_COMPANY_MISMATCH",
        message: "Access denied",
        userMessage: "You do not have access to this application.",
      });
    }

    // Filter private notes - only show private notes to creator
    const notes = (application.notes || []).filter((note: { isPrivate: boolean; userId: string }) => {
      if (!note.isPrivate) return true;
      return note.userId === req.user.id;
    });

    return {
      success: true,
      data: notes,
    };
  }

  /**
   * Delete a note from an application
   *
   * @security Requires authentication
   * @security Only note creator or ADMIN can delete
   */
  @Delete(":applicationId/notes/:noteId")
  @HttpCode(HttpStatus.OK)
  async deleteNote(
    @Param("applicationId", ParseUUIDPipe) applicationId: string,
    @Param("noteId", ParseUUIDPipe) noteId: string,
    @Req() req: AuthenticatedRequest
  ) {
    this.logger.log(`Deleting note: ${noteId} from application: ${applicationId}`);

    const application = await this.applicationsService.findById(applicationId);

    if (!application) {
      throw new NotFoundException({
        code: "RES_APPLICATION_NOT_FOUND",
        message: "Application not found",
        userMessage: "The application does not exist.",
      });
    }

    // SECURITY: Verify company ownership through job
    if (application.job.companyId !== req.user.companyId) {
      throw new ForbiddenException({
        code: "AUTH_COMPANY_MISMATCH",
        message: "Access denied",
        userMessage: "You do not have access to this application.",
      });
    }

    // Find the note
    const note = (application.notes || []).find((n: { id: string }) => n.id === noteId);

    if (!note) {
      throw new NotFoundException({
        code: "RES_NOTE_NOT_FOUND",
        message: "Note not found",
        userMessage: "The note you are trying to delete does not exist.",
      });
    }

    // Only note creator or ADMIN can delete
    if (note.userId !== req.user.id && req.user.role !== "ADMIN") {
      throw new ForbiddenException({
        code: "AUTH_INSUFFICIENT_ROLE",
        message: "Insufficient permissions",
        userMessage: "You can only delete your own notes.",
      });
    }

    await this.applicationsService.deleteNote(noteId);

    this.logger.log(`Note deleted: ${noteId} by user: ${req.user.id}`);

    return {
      success: true,
      message: "Note deleted successfully",
    };
  }

  /**
   * Get applications by job
   *
   * @security Requires authentication
   * @security Verifies job belongs to user's company
   */
  @Get("by-job/:jobId")
  async findByJob(
    @Param("jobId", ParseUUIDPipe) jobId: string,
    @Req() req: AuthenticatedRequest,
    @Query() query: ApplicationQueryDto
  ) {
    this.logger.debug(`Fetching applications for job: ${jobId}`);

    // Verify job exists and belongs to user's company
    const job = await this.applicationsService.getJobById(jobId);

    if (!job) {
      throw new NotFoundException({
        code: "RES_JOB_NOT_FOUND",
        message: "Job not found",
        userMessage: "The job posting does not exist.",
      });
    }

    if (job.companyId !== req.user.companyId) {
      throw new ForbiddenException({
        code: "AUTH_COMPANY_MISMATCH",
        message: "Access denied",
        userMessage: "You do not have access to this job posting.",
      });
    }

    const result = await this.applicationsService.findByJob(jobId, query);

    return {
      success: true,
      data: result.data,
      pagination: result.pagination,
    };
  }
}
