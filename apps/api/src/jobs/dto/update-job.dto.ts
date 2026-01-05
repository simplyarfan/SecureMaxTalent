import { PartialType } from "@nestjs/mapped-types";
import { CreateJobDto } from "./create-job.dto";
import { IsOptional, IsEnum } from "class-validator";

/**
 * Job status enum matching Prisma schema
 */
export enum JobStatus {
  DRAFT = "DRAFT",
  ACTIVE = "ACTIVE",
  PAUSED = "PAUSED",
  ARCHIVED = "ARCHIVED",
}

/**
 * Update Job DTO
 *
 * All fields from CreateJobDto are optional for partial updates.
 * Includes status field that can only be set on update.
 */
export class UpdateJobDto extends PartialType(CreateJobDto) {
  @IsOptional()
  @IsEnum(JobStatus, {
    message: `Status must be one of: ${Object.values(JobStatus).join(", ")}`,
  })
  status?: JobStatus;
}
