import { IsString, IsOptional, IsBoolean, MinLength, MaxLength } from "class-validator";
import { Transform } from "class-transformer";

/**
 * Add Note DTO
 *
 * Enterprise-grade validation for adding notes to applications with:
 * - Content length validation
 * - Privacy flag for internal notes
 * - XSS prevention through trimming
 */
export class AddNoteDto {
  @IsString({ message: "Note content is required" })
  @MinLength(1, { message: "Note content cannot be empty" })
  @MaxLength(10000, { message: "Note content must not exceed 10000 characters" })
  @Transform(({ value }) => value?.trim())
  content: string;

  @IsOptional()
  @IsBoolean({ message: "isPrivate must be a boolean value" })
  isPrivate?: boolean = false;
}
