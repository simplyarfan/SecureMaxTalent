import { PartialType } from "@nestjs/mapped-types";
import { CreateCandidateDto } from "./create-candidate.dto";
import { IsOptional, IsBoolean } from "class-validator";

/**
 * Update Candidate DTO
 *
 * All fields from CreateCandidateDto are optional for partial updates.
 * Includes additional fields that can only be set on update.
 */
export class UpdateCandidateDto extends PartialType(CreateCandidateDto) {
  @IsOptional()
  @IsBoolean({ message: "isHired must be a boolean value" })
  isHired?: boolean;
}
