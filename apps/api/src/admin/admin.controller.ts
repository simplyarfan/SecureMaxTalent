import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Req,
  ForbiddenException,
} from "@nestjs/common";
import { AdminService } from "./admin.service";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import {
  InviteTeamMemberDto,
  UpdateRoleDto,
  UpdateStatusDto,
  TeamQueryDto,
  MetricsQueryDto,
} from "./dto";

interface AuthenticatedRequest {
  user: {
    id: string;
    email: string;
    role: string;
    companyId: string;
  };
}

/**
 * Admin Controller
 *
 * Endpoints for team management and metrics.
 * All endpoints require ADMIN role.
 */
@Controller("admin")
@UseGuards(JwtAuthGuard)
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  /**
   * Middleware to verify admin access
   */
  private verifyAdmin(req: AuthenticatedRequest) {
    if (req.user.role !== "ADMIN") {
      throw new ForbiddenException("Admin access required");
    }
  }

  // =============================================
  // Team Management
  // =============================================

  /**
   * GET /admin/team
   * List all team members
   */
  @Get("team")
  async getTeamMembers(
    @Req() req: AuthenticatedRequest,
    @Query() query: TeamQueryDto
  ) {
    this.verifyAdmin(req);
    const result = await this.adminService.getTeamMembers(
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
   * GET /admin/team/:id
   * Get a specific team member
   */
  @Get("team/:id")
  async getTeamMember(
    @Req() req: AuthenticatedRequest,
    @Param("id") id: string
  ) {
    this.verifyAdmin(req);
    const user = await this.adminService.getTeamMember(req.user.companyId, id);
    return {
      success: true,
      data: user,
    };
  }

  /**
   * POST /admin/team/invite
   * Invite a new team member
   */
  @Post("team/invite")
  async inviteTeamMember(
    @Req() req: AuthenticatedRequest,
    @Body() dto: InviteTeamMemberDto
  ) {
    this.verifyAdmin(req);
    const result = await this.adminService.inviteTeamMember(
      req.user.companyId,
      req.user.id,
      dto
    );
    return {
      success: true,
      data: result.user,
      // Include temp password only in non-production
      ...(process.env.NODE_ENV !== "production" && {
        temporaryPassword: result.temporaryPassword,
      }),
    };
  }

  /**
   * PATCH /admin/team/:id/role
   * Update a team member's role
   */
  @Patch("team/:id/role")
  async updateRole(
    @Req() req: AuthenticatedRequest,
    @Param("id") id: string,
    @Body() dto: UpdateRoleDto
  ) {
    this.verifyAdmin(req);
    const user = await this.adminService.updateRole(
      req.user.companyId,
      req.user.id,
      id,
      dto.role
    );
    return {
      success: true,
      data: user,
    };
  }

  /**
   * PATCH /admin/team/:id/status
   * Activate or deactivate a team member
   */
  @Patch("team/:id/status")
  async updateStatus(
    @Req() req: AuthenticatedRequest,
    @Param("id") id: string,
    @Body() dto: UpdateStatusDto
  ) {
    this.verifyAdmin(req);
    const user = await this.adminService.updateStatus(
      req.user.companyId,
      req.user.id,
      id,
      dto.isActive
    );
    return {
      success: true,
      data: user,
    };
  }

  /**
   * DELETE /admin/team/:id
   * Remove a team member
   */
  @Delete("team/:id")
  async removeTeamMember(
    @Req() req: AuthenticatedRequest,
    @Param("id") id: string
  ) {
    this.verifyAdmin(req);
    await this.adminService.removeTeamMember(
      req.user.companyId,
      req.user.id,
      id
    );
    return {
      success: true,
      message: "Team member removed successfully",
    };
  }

  // =============================================
  // Metrics
  // =============================================

  /**
   * GET /admin/metrics/overview
   * Get company overview metrics
   */
  @Get("metrics/overview")
  async getOverviewMetrics(@Req() req: AuthenticatedRequest) {
    this.verifyAdmin(req);
    const metrics = await this.adminService.getOverviewMetrics(
      req.user.companyId
    );
    return {
      success: true,
      data: metrics,
    };
  }

  /**
   * GET /admin/metrics/recruiters
   * Get per-recruiter performance metrics
   */
  @Get("metrics/recruiters")
  async getRecruiterMetrics(
    @Req() req: AuthenticatedRequest,
    @Query() query: MetricsQueryDto
  ) {
    this.verifyAdmin(req);
    const metrics = await this.adminService.getRecruiterMetrics(
      req.user.companyId,
      query
    );
    return {
      success: true,
      data: metrics,
    };
  }

  /**
   * GET /admin/metrics/funnel
   * Get hiring funnel metrics
   */
  @Get("metrics/funnel")
  async getHiringFunnelMetrics(
    @Req() req: AuthenticatedRequest,
    @Query() query: MetricsQueryDto
  ) {
    this.verifyAdmin(req);
    const metrics = await this.adminService.getHiringFunnelMetrics(
      req.user.companyId,
      query
    );
    return {
      success: true,
      data: metrics,
    };
  }
}
