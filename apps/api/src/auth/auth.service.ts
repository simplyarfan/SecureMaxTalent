import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  BadRequestException,
  InternalServerErrorException,
  Logger,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import * as bcrypt from "bcryptjs";
import { UsersService } from "../users/users.service";
import { LoginDto, RegisterDto } from "./auth.dto";

/**
 * Security Constants
 * IMPORTANT: Bcrypt rounds must be at least 12 for production security
 */
const BCRYPT_ROUNDS = 12;
const ACCESS_TOKEN_EXPIRY = "15m";
const REFRESH_TOKEN_EXPIRY = "7d";

/**
 * JWT Payload Interface
 */
interface JwtPayload {
  sub: string;
  email: string;
  companyId: string;
  role: string;
  iat?: number;
  exp?: number;
}

/**
 * Authentication Service
 *
 * Enterprise-grade authentication with:
 * - Secure password hashing (bcrypt, 12 rounds)
 * - JWT-based authentication with refresh tokens
 * - Comprehensive error handling
 * - Audit logging
 */
@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService
  ) {}

  /**
   * Register a new user
   *
   * @param dto - Registration data
   * @returns User data and authentication tokens
   * @throws ConflictException if email already exists
   * @throws BadRequestException if validation fails
   */
  async register(dto: RegisterDto): Promise<{
    user: {
      id: string;
      email: string;
      fullName: string;
      role: string;
      companyId: string;
    };
    accessToken: string;
    refreshToken: string;
  }> {
    this.logger.log(`Registration attempt for email: ${dto.email}`);

    try {
      // Check if user already exists
      const existingUser = await this.usersService.findByEmail(dto.email);
      if (existingUser) {
        this.logger.warn(`Registration failed: Email already exists - ${dto.email}`);
        throw new ConflictException({
          code: "RES_DUPLICATE_EMAIL",
          message: "An account with this email already exists",
          userMessage: "This email is already registered. Please sign in or use a different email.",
        });
      }

      // Hash password with secure bcrypt rounds
      const hashedPassword = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);

      // Create user
      const user = await this.usersService.create({
        email: dto.email.toLowerCase().trim(),
        passwordHash: hashedPassword,
        fullName: dto.fullName.trim(),
        companyId: dto.companyId,
      });

      // Generate tokens with full payload
      const tokens = await this.generateTokens({
        sub: user.id,
        email: user.email,
        companyId: user.companyId,
        role: user.role,
      });

      this.logger.log(`User registered successfully: ${user.id}`);

      return {
        user: {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          role: user.role,
          companyId: user.companyId,
        },
        ...tokens,
      };
    } catch (error) {
      if (error instanceof ConflictException) {
        throw error;
      }
      this.logger.error(`Registration error: ${error instanceof Error ? error.message : 'Unknown error'}`, error instanceof Error ? error.stack : undefined);
      throw new InternalServerErrorException({
        code: "SYS_INTERNAL_ERROR",
        message: "Failed to create account",
        userMessage: "Unable to create your account. Please try again later.",
      });
    }
  }

  /**
   * Authenticate user with email and password
   *
   * @param dto - Login credentials
   * @returns User data and authentication tokens
   * @throws UnauthorizedException if credentials are invalid
   */
  async login(dto: LoginDto): Promise<{
    user: {
      id: string;
      email: string;
      fullName: string;
      role: string;
      companyId: string;
      avatarUrl: string | null;
    };
    accessToken: string;
    refreshToken: string;
  }> {
    const email = dto.email.toLowerCase().trim();
    this.logger.log(`Login attempt for: ${email}`);

    try {
      // Find user by email
      const user = await this.usersService.findByEmail(email);
      if (!user) {
        this.logger.warn(`Login failed: User not found - ${email}`);
        // Use generic message to prevent email enumeration
        throw new UnauthorizedException({
          code: "AUTH_INVALID_CREDENTIALS",
          message: "Invalid credentials",
          userMessage: "The email or password you entered is incorrect.",
        });
      }

      // Check if account is active
      if (!user.isActive) {
        this.logger.warn(`Login failed: Account disabled - ${email}`);
        throw new UnauthorizedException({
          code: "AUTH_ACCOUNT_DISABLED",
          message: "Account is disabled",
          userMessage: "Your account has been deactivated. Please contact support.",
        });
      }

      // Check if user has password (might be OAuth-only)
      if (!user.passwordHash) {
        this.logger.warn(`Login failed: No password set - ${email}`);
        throw new UnauthorizedException({
          code: "AUTH_INVALID_CREDENTIALS",
          message: "Password login not available",
          userMessage: "Please sign in using your connected account (Microsoft).",
        });
      }

      // Verify password with timing-safe comparison
      const isPasswordValid = await bcrypt.compare(dto.password, user.passwordHash);
      if (!isPasswordValid) {
        this.logger.warn(`Login failed: Invalid password - ${email}`);
        throw new UnauthorizedException({
          code: "AUTH_INVALID_CREDENTIALS",
          message: "Invalid credentials",
          userMessage: "The email or password you entered is incorrect.",
        });
      }

      // Generate tokens with full payload
      const tokens = await this.generateTokens({
        sub: user.id,
        email: user.email,
        companyId: user.companyId,
        role: user.role,
      });

      this.logger.log(`User logged in successfully: ${user.id}`);

      return {
        user: {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          role: user.role,
          companyId: user.companyId,
          avatarUrl: user.avatarUrl,
        },
        ...tokens,
      };
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      this.logger.error(`Login error: ${error instanceof Error ? error.message : 'Unknown error'}`, error instanceof Error ? error.stack : undefined);
      throw new InternalServerErrorException({
        code: "SYS_INTERNAL_ERROR",
        message: "Login failed",
        userMessage: "Unable to sign in. Please try again later.",
      });
    }
  }

  /**
   * Generate access and refresh tokens
   *
   * @param payload - JWT payload data
   * @returns Access and refresh tokens
   */
  async generateTokens(payload: Omit<JwtPayload, 'iat' | 'exp'>): Promise<{
    accessToken: string;
    refreshToken: string;
  }> {
    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(payload, { expiresIn: ACCESS_TOKEN_EXPIRY }),
      this.jwtService.signAsync(payload, { expiresIn: REFRESH_TOKEN_EXPIRY }),
    ]);

    return { accessToken, refreshToken };
  }

  /**
   * Refresh authentication tokens
   *
   * @param refreshToken - Current refresh token
   * @returns New access and refresh tokens
   * @throws UnauthorizedException if refresh token is invalid
   */
  async refreshTokens(refreshToken: string): Promise<{
    accessToken: string;
    refreshToken: string;
  }> {
    try {
      const payload = await this.jwtService.verifyAsync<JwtPayload>(refreshToken);

      // Verify user still exists and is active
      const user = await this.usersService.findByEmail(payload.email);
      if (!user || !user.isActive) {
        throw new UnauthorizedException({
          code: "AUTH_TOKEN_INVALID",
          message: "User no longer valid",
          userMessage: "Your session is no longer valid. Please sign in again.",
        });
      }

      // Generate new tokens
      const tokens = await this.generateTokens({
        sub: user.id,
        email: user.email,
        companyId: user.companyId,
        role: user.role,
      });

      this.logger.debug(`Tokens refreshed for user: ${user.id}`);

      return tokens;
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      this.logger.warn(`Token refresh failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
      throw new UnauthorizedException({
        code: "AUTH_REFRESH_TOKEN_INVALID",
        message: "Invalid refresh token",
        userMessage: "Your session has expired. Please sign in again.",
      });
    }
  }

  /**
   * Validate JWT payload and return user
   *
   * @param payload - Decoded JWT payload
   * @returns User data for request context
   */
  async validateUser(payload: JwtPayload): Promise<{
    id: string;
    email: string;
    role: string;
    companyId: string;
  }> {
    const user = await this.usersService.findByEmail(payload.email);
    if (!user || !user.isActive) {
      throw new UnauthorizedException({
        code: "AUTH_TOKEN_INVALID",
        message: "User not found or inactive",
        userMessage: "Your session is invalid. Please sign in again.",
      });
    }

    return {
      id: user.id,
      email: user.email,
      role: user.role,
      companyId: user.companyId,
    };
  }

  /**
   * Hash a password using bcrypt
   * Exposed for use in password reset flows
   */
  async hashPassword(password: string): Promise<string> {
    return bcrypt.hash(password, BCRYPT_ROUNDS);
  }

  /**
   * Compare password with hash
   * Exposed for use in password change flows
   */
  async comparePassword(password: string, hash: string): Promise<boolean> {
    return bcrypt.compare(password, hash);
  }
}
