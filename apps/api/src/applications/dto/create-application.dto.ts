import {
  IsString,
  IsOptional,
  IsUUID,
  IsEnum,
  MaxLength,
  IsUrl,
} from "class-validator";
import { Transform } from "class-transformer";

/**
 * Application source enum matching Prisma schema
 */
export enum ApplicationSource {
  DIRECT = "DIRECT",
  RECRUITER = "RECRUITER",
  REFERRAL = "REFERRAL",
  LINKEDIN = "LINKEDIN",
  INDEED = "INDEED",
  JOB_BOARD = "JOB_BOARD",
  GUEST = "GUEST",
}

/**
 * Create Application DTO
 *
 * Enterprise-grade validation for application creation with:
 * - UUID validation for related entities
 * - Source tracking
 * - Cover letter length limits
 */
export class CreateApplicationDto {
  @IsUUID("4", { message: "Job ID must be a valid UUID" })
  jobId: string;

  @IsUUID("4", { message: "Candidate ID must be a valid UUID" })
  candidateId: string;

  @IsOptional()
  @IsEnum(ApplicationSource, {
    message: `Source must be one of: ${Object.values(ApplicationSource).join(", ")}`,
  })
  source?: ApplicationSource = ApplicationSource.RECRUITER;

  @IsOptional()
  @IsString()
  @MaxLength(50, { message: "Source detail must not exceed 50 characters" })
  @Transform(({ value }) => value?.trim())
  sourceDetail?: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000, { message: "Cover letter must not exceed 5000 characters" })
  @Transform(({ value }) => value?.trim())
  coverLetter?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50, { message: "Expected salary must not exceed 50 characters" })
  @Transform(({ value }) => value?.trim())
  expectedSalary?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50, { message: "Notice period must not exceed 50 characters" })
  @Transform(({ value }) => value?.trim())
  noticePeriod?: string;

  @IsOptional()
  @IsUrl({}, { message: "Resume URL must be a valid URL" })
  @MaxLength(1000, { message: "Resume URL must not exceed 1000 characters" })
  resumeUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255, { message: "Resume file name must not exceed 255 characters" })
  resumeFileName?: string;
}
