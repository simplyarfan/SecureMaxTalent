import { IsEnum, IsOptional, IsString, MaxLength } from "class-validator";
import { Transform } from "class-transformer";

/**
 * Application status enum matching Prisma schema
 */
export enum ApplicationStatus {
  NEW = "NEW",
  SCREENING = "SCREENING",
  INTERVIEW = "INTERVIEW",
  OFFER = "OFFER",
  HIRED = "HIRED",
  REJECTED = "REJECTED",
  WITHDRAWN = "WITHDRAWN",
  HIRED_ELSEWHERE = "HIRED_ELSEWHERE",
}

/**
 * Update Application Status DTO
 *
 * Enterprise-grade validation for status transitions with:
 * - Valid status enum enforcement
 * - Optional rejection stage tracking
 * - Audit trail support
 */
export class UpdateStatusDto {
  @IsEnum(ApplicationStatus, {
    message: `Status must be one of: ${Object.values(ApplicationStatus).join(", ")}`,
  })
  status: ApplicationStatus;

  @IsOptional()
  @IsString()
  @MaxLength(50, { message: "Rejected at stage must not exceed 50 characters" })
  @Transform(({ value }) => value?.trim())
  rejectedAtStage?: string;
}
