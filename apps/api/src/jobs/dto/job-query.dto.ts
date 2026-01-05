import {
  IsOptional,
  IsString,
  IsInt,
  Min,
  Max,
  IsEnum,
  IsArray,
} from "class-validator";
import { Transform, Type } from "class-transformer";
import { JobStatus } from "./update-job.dto";
import { EmploymentType } from "./create-job.dto";

/**
 * Sort direction for job queries
 */
export enum SortDirection {
  ASC = "asc",
  DESC = "desc",
}

/**
 * Sortable fields for jobs
 */
export enum JobSortField {
  CREATED_AT = "createdAt",
  UPDATED_AT = "updatedAt",
  TITLE = "title",
  PUBLISHED_AT = "publishedAt",
}

/**
 * Job Query DTO
 *
 * Enterprise-grade query parameters for job listings with:
 * - Pagination with sensible limits
 * - Search functionality
 * - Status and type filtering
 * - Department filtering
 * - Sorting options
 */
export class JobQueryDto {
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
  @IsString()
  @Transform(({ value }) => value?.trim())
  search?: string;

  @IsOptional()
  @IsEnum(JobStatus, {
    message: `Status must be one of: ${Object.values(JobStatus).join(", ")}`,
  })
  status?: JobStatus;

  @IsOptional()
  @IsEnum(EmploymentType, {
    message: `Employment type must be one of: ${Object.values(EmploymentType).join(", ")}`,
  })
  employmentType?: EmploymentType;

  @IsOptional()
  @IsString()
  @Transform(({ value }) => value?.trim())
  department?: string;

  @IsOptional()
  @IsString()
  @Transform(({ value }) => value?.trim())
  location?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @Transform(({ value }) => {
    if (typeof value === "string") {
      return value.split(",").map((s: string) => s.trim()).filter(Boolean);
    }
    return value;
  })
  skills?: string[];

  @IsOptional()
  @IsEnum(JobSortField, {
    message: `Sort field must be one of: ${Object.values(JobSortField).join(", ")}`,
  })
  sortBy?: JobSortField = JobSortField.CREATED_AT;

  @IsOptional()
  @IsEnum(SortDirection, {
    message: "Sort direction must be 'asc' or 'desc'",
  })
  sortDirection?: SortDirection = SortDirection.DESC;
}
