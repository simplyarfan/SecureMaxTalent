import {
  IsOptional,
  IsString,
  IsInt,
  Min,
  Max,
  IsEnum,
  IsArray,
  IsBoolean,
} from "class-validator";
import { Transform, Type } from "class-transformer";

/**
 * Sort direction for candidate queries
 */
export enum SortDirection {
  ASC = "asc",
  DESC = "desc",
}

/**
 * Sortable fields for candidates
 */
export enum CandidateSortField {
  CREATED_AT = "createdAt",
  UPDATED_AT = "updatedAt",
  FULL_NAME = "fullName",
  EMAIL = "email",
  EXPERIENCE_YEARS = "experienceYears",
}

/**
 * Candidate Query DTO
 *
 * Enterprise-grade query parameters with:
 * - Pagination with sensible limits
 * - Search functionality
 * - Filtering by skills and experience
 * - Sorting options
 */
export class CandidateQueryDto {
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
  @IsInt()
  @Min(0)
  @Type(() => Number)
  minExperience?: number;

  @IsOptional()
  @IsInt()
  @Max(60)
  @Type(() => Number)
  maxExperience?: number;

  @IsOptional()
  @IsBoolean()
  @Transform(({ value }) => value === "true" || value === true)
  isHired?: boolean;

  @IsOptional()
  @IsEnum(CandidateSortField, {
    message: `Sort field must be one of: ${Object.values(CandidateSortField).join(", ")}`,
  })
  sortBy?: CandidateSortField = CandidateSortField.CREATED_AT;

  @IsOptional()
  @IsEnum(SortDirection, {
    message: "Sort direction must be 'asc' or 'desc'",
  })
  sortDirection?: SortDirection = SortDirection.DESC;
}
