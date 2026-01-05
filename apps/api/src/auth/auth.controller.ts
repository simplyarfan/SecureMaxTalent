import {
  Controller,
  Post,
  Body,
  HttpCode,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { AuthService } from "./auth.service";
import { LoginDto, RegisterDto, RefreshTokenDto } from "./auth.dto";

/**
 * Authentication Controller
 *
 * Enterprise-grade authentication with:
 * - Strict rate limiting to prevent brute force attacks
 * - IP-based rate limiting (prevents enumeration attacks)
 * - Comprehensive input validation
 * - Audit logging
 *
 * Rate Limiting:
 * - register/login: 5 requests per 15 minutes per IP
 * - refresh: 30 requests per minute per user
 */
@Controller("auth")
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(private authService: AuthService) {}

  /**
   * User Registration
   *
   * @security Rate limited to 5 requests per 15 minutes per IP
   * @security Prevents account enumeration attacks
   */
  @Post("register")
  @Throttle({ default: { limit: 5, ttl: 900000 } }) // 5 requests per 15 minutes (900 seconds = 900000ms)
  async register(@Body() dto: RegisterDto) {
    this.logger.log(`Registration attempt for email: ${dto.email}`);

    const result = await this.authService.register(dto);

    this.logger.log(`Registration successful for email: ${dto.email}`);

    return {
      success: true,
      data: result,
    };
  }

  /**
   * User Login
   *
   * @security Rate limited to 5 requests per 15 minutes per IP
   * @security Prevents credential stuffing and brute force attacks
   */
  @Post("login")
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 900000 } }) // 5 requests per 15 minutes (900 seconds = 900000ms)
  async login(@Body() dto: LoginDto) {
    this.logger.log(`Login attempt for email: ${dto.email}`);

    const result = await this.authService.login(dto);

    this.logger.log(`Login successful for user: ${result.user.id}`);

    return {
      success: true,
      data: result,
    };
  }

  /**
   * Token Refresh
   *
   * @security Rate limited to 30 requests per minute per user
   * @security Prevents token abuse
   */
  @Post("refresh")
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 30, ttl: 60000 } }) // 30 requests per minute (60 seconds = 60000ms)
  async refresh(@Body() dto: RefreshTokenDto) {
    this.logger.debug("Token refresh attempt");

    const tokens = await this.authService.refreshTokens(dto.refreshToken);

    this.logger.debug("Token refresh successful");

    return {
      success: true,
      data: tokens,
    };
  }
}
