import {
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  MinLength,
  IsBoolean,
  IsInt,
  Min,
  Max,
} from "class-validator";
import { Transform } from "class-transformer";

/**
 * User roles available in the system
 */
export enum UserRole {
  ADMIN = "ADMIN",
  RECRUITER = "RECRUITER",
  HIRING_MANAGER = "HIRING_MANAGER",
}

/**
 * DTO for inviting a new team member
 */
export class InviteTeamMemberDto {
  @IsEmail()
  @Transform(({ value }) => value?.toLowerCase().trim())
  email: string;

  @IsString()
  @MinLength(2)
  fullName: string;

  @IsEnum(UserRole)
  role: UserRole;
}

/**
 * DTO for updating a team member's role
 */
export class UpdateRoleDto {
  @IsEnum(UserRole)
  role: UserRole;
}

/**
 * DTO for updating a team member's status
 */
export class UpdateStatusDto {
  @IsBoolean()
  isActive: boolean;
}

/**
 * Query params for team member list
 */
export class TeamQueryDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  @Transform(({ value }) => parseInt(value, 10))
  page?: number = 1;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  @Transform(({ value }) => parseInt(value, 10))
  limit?: number = 20;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsEnum(UserRole)
  role?: UserRole;

  @IsOptional()
  @Transform(({ value }) => value === "true" || value === true)
  @IsBoolean()
  isActive?: boolean;
}

/**
 * Query params for metrics
 */
export class MetricsQueryDto {
  @IsOptional()
  @IsString()
  startDate?: string;

  @IsOptional()
  @IsString()
  endDate?: string;

  @IsOptional()
  @IsString()
  recruiterId?: string;
}
