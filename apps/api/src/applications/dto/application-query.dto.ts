import {
  IsOptional,
  IsString,
  IsInt,
  Min,
  Max,
  IsEnum,
  IsUUID,
} from "class-validator";
import { Transform, Type } from "class-transformer";
import { ApplicationStatus } from "./update-status.dto";
import { ApplicationSource } from "./create-application.dto";

/**
 * Sort direction for application queries
 */
export enum SortDirection {
  ASC = "asc",
  DESC = "desc",
}

/**
 * Sortable fields for applications
 */
export enum ApplicationSortField {
  CREATED_AT = "createdAt",
  UPDATED_AT = "updatedAt",
  STATUS = "status",
  MATCH_SCORE = "matchScore",
}

/**
 * Application Query DTO
 *
 * Enterprise-grade query parameters for application listings with:
 * - Pagination with sensible limits
 * - Job and candidate filtering
 * - Status and source filtering
 * - Sorting options
 */
export class ApplicationQueryDto {
  @IsOptional()
  @IsInt({ message: "Page must be a whole number" })
  @Min(1, { message: "Page must be at least 1" })
  @Type(() => Number)
  page?: number = 1;

  @IsOptional()
  @IsInt({ message: "Limit must be a whole number" })
  @Min(1, { message: "Limit must be at least 1" })
  @Max(100, { message: "Limit cannot exceed 100" })
  @Type(() => Number)
  limit?: number = 20;

  @IsOptional()
  @IsUUID("4", { message: "Job ID must be a valid UUID" })
  jobId?: string;

  @IsOptional()
  @IsUUID("4", { message: "Candidate ID must be a valid UUID" })
  candidateId?: string;

  @IsOptional()
  @IsEnum(ApplicationStatus, {
    message: `Status must be one of: ${Object.values(ApplicationStatus).join(", ")}`,
  })
  status?: ApplicationStatus;

  @IsOptional()
  @IsEnum(ApplicationSource, {
    message: `Source must be one of: ${Object.values(ApplicationSource).join(", ")}`,
  })
  source?: ApplicationSource;

  @IsOptional()
  @IsString()
  @Transform(({ value }) => value?.trim())
  search?: string;

  @IsOptional()
  @IsEnum(ApplicationSortField, {
    message: `Sort field must be one of: ${Object.values(ApplicationSortField).join(", ")}`,
  })
  sortBy?: ApplicationSortField = ApplicationSortField.CREATED_AT;

  @IsOptional()
  @IsEnum(SortDirection, {
    message: "Sort direction must be 'asc' or 'desc'",
  })
  sortDirection?: SortDirection = SortDirection.DESC;
}
