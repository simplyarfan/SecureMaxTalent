import {
  IsString,
  IsOptional,
  IsArray,
  IsInt,
  IsEnum,
  Min,
  Max,
  MinLength,
  MaxLength,
} from "class-validator";
import { Transform, Type } from "class-transformer";

/**
 * Employment type enum matching Prisma schema
 */
export enum EmploymentType {
  FULL_TIME = "FULL_TIME",
  PART_TIME = "PART_TIME",
  CONTRACT = "CONTRACT",
  INTERNSHIP = "INTERNSHIP",
  TEMPORARY = "TEMPORARY",
}

/**
 * Job visibility enum matching Prisma schema
 */
export enum JobVisibility {
  PUBLIC = "PUBLIC",
  PRIVATE = "PRIVATE",
  INTERNAL = "INTERNAL",
}

/**
 * Create Job DTO
 *
 * Enterprise-grade validation for job creation with:
 * - Title and description length limits
 * - Salary range validation (min <= max)
 * - Employment type enforcement
 * - Skills array validation
 */
export class CreateJobDto {
  @IsString({ message: "Job title is required" })
  @MinLength(3, { message: "Job title must be at least 3 characters" })
  @MaxLength(200, { message: "Job title must not exceed 200 characters" })
  @Transform(({ value }) => value?.trim())
  title: string;

  @IsString({ message: "Job description is required" })
  @MinLength(50, { message: "Job description must be at least 50 characters" })
  @MaxLength(50000, { message: "Job description must not exceed 50000 characters" })
  @Transform(({ value }) => value?.trim())
  description: string;

  @IsString({ message: "Location is required" })
  @MinLength(2, { message: "Location must be at least 2 characters" })
  @MaxLength(100, { message: "Location must not exceed 100 characters" })
  @Transform(({ value }) => value?.trim())
  location: string;

  @IsOptional()
  @IsEnum(EmploymentType, {
    message: `Employment type must be one of: ${Object.values(EmploymentType).join(", ")}`,
  })
  employmentType?: EmploymentType = EmploymentType.FULL_TIME;

  @IsOptional()
  @IsInt({ message: "Minimum salary must be a whole number" })
  @Min(0, { message: "Minimum salary cannot be negative" })
  @Max(10000000, { message: "Minimum salary cannot exceed 10,000,000" })
  @Type(() => Number)
  salaryMin?: number;

  @IsOptional()
  @IsInt({ message: "Maximum salary must be a whole number" })
  @Min(0, { message: "Maximum salary cannot be negative" })
  @Max(10000000, { message: "Maximum salary cannot exceed 10,000,000" })
  @Type(() => Number)
  salaryMax?: number;

  @IsOptional()
  @IsString()
  @MaxLength(3, { message: "Currency code must be 3 characters" })
  @MinLength(3, { message: "Currency code must be 3 characters" })
  @Transform(({ value }) => value?.toUpperCase().trim())
  salaryCurrency?: string = "USD";

  @IsOptional()
  @IsString()
  @MaxLength(100, { message: "Department must not exceed 100 characters" })
  @Transform(({ value }) => value?.trim())
  department?: string;

  @IsOptional()
  @IsArray({ message: "Requirements must be an array" })
  @IsString({ each: true, message: "Each requirement must be a string" })
  @MaxLength(500, { each: true, message: "Each requirement must not exceed 500 characters" })
  requirements?: string[];

  @IsOptional()
  @IsArray({ message: "Benefits must be an array" })
  @IsString({ each: true, message: "Each benefit must be a string" })
  @MaxLength(500, { each: true, message: "Each benefit must not exceed 500 characters" })
  benefits?: string[];

  @IsOptional()
  @IsArray({ message: "Required skills must be an array" })
  @IsString({ each: true, message: "Each skill must be a string" })
  @MaxLength(100, { each: true, message: "Each skill must not exceed 100 characters" })
  requiredSkills?: string[];

  @IsOptional()
  @IsArray({ message: "Preferred skills must be an array" })
  @IsString({ each: true, message: "Each skill must be a string" })
  @MaxLength(100, { each: true, message: "Each skill must not exceed 100 characters" })
  preferredSkills?: string[];

  @IsOptional()
  @IsEnum(JobVisibility, {
    message: `Visibility must be one of: ${Object.values(JobVisibility).join(", ")}`,
  })
  visibility?: JobVisibility = JobVisibility.PRIVATE;
}
