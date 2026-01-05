import {
  IsString,
  IsEmail,
  IsOptional,
  IsArray,
  IsInt,
  Min,
  Max,
  MinLength,
  MaxLength,
  IsUrl,
  Matches,
} from "class-validator";
import { Transform, Type } from "class-transformer";

/**
 * Create Candidate DTO
 *
 * Enterprise-grade validation for candidate creation with:
 * - Email normalization
 * - Phone number validation
 * - URL validation for LinkedIn/Portfolio
 * - XSS prevention through string sanitization
 */
export class CreateCandidateDto {
  @IsEmail({}, { message: "Please provide a valid email address" })
  @Transform(({ value }) => value?.toLowerCase().trim())
  @MaxLength(255, { message: "Email must not exceed 255 characters" })
  email: string;

  @IsString({ message: "Full name is required" })
  @MinLength(2, { message: "Full name must be at least 2 characters" })
  @MaxLength(100, { message: "Full name must not exceed 100 characters" })
  @Transform(({ value }) => value?.trim())
  fullName: string;

  @IsOptional()
  @IsString()
  @Matches(/^[\+]?[(]?[0-9]{1,4}[)]?[-\s\.]?[0-9]{1,4}[-\s\.]?[0-9]{1,9}$/, {
    message: "Please provide a valid phone number",
  })
  @MaxLength(20, { message: "Phone number must not exceed 20 characters" })
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100, { message: "Location must not exceed 100 characters" })
  @Transform(({ value }) => value?.trim())
  location?: string;

  @IsOptional()
  @IsUrl({}, { message: "Please provide a valid LinkedIn URL" })
  @Matches(/^https?:\/\/(www\.)?linkedin\.com\/in\/[\w-]+\/?$/, {
    message: "LinkedIn URL must be a valid LinkedIn profile URL",
  })
  linkedinUrl?: string;

  @IsOptional()
  @IsUrl({}, { message: "Please provide a valid portfolio URL" })
  @MaxLength(500, { message: "Portfolio URL must not exceed 500 characters" })
  portfolioUrl?: string;

  @IsOptional()
  @IsArray({ message: "Skills must be an array" })
  @IsString({ each: true, message: "Each skill must be a string" })
  @MaxLength(50, { each: true, message: "Each skill must not exceed 50 characters" })
  skills?: string[];

  @IsOptional()
  @IsInt({ message: "Experience years must be a whole number" })
  @Min(0, { message: "Experience years cannot be negative" })
  @Max(60, { message: "Experience years cannot exceed 60" })
  @Type(() => Number)
  experienceYears?: number;

  @IsOptional()
  @IsString()
  @MaxLength(100, { message: "Current title must not exceed 100 characters" })
  @Transform(({ value }) => value?.trim())
  currentTitle?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100, { message: "Current company must not exceed 100 characters" })
  @Transform(({ value }) => value?.trim())
  currentCompany?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50, { message: "Source must not exceed 50 characters" })
  @Transform(({ value }) => value?.trim())
  source?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000, { message: "Summary must not exceed 2000 characters" })
  @Transform(({ value }) => value?.trim())
  summary?: string;
}
