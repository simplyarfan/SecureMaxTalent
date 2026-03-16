/**
 * CV Parser
 *
 * Re-exports from shared @apex-talent/utils/parsers package.
 * This file is kept for backwards compatibility with existing imports.
 *
 * @deprecated Import directly from '@apex-talent/utils/parsers' instead
 */

export {
  parseCV,
  parseCVAsync,
  validateCVContent,
  type ParsedCVData,
  type ExperienceEntry,
  type EducationEntry,
  type CertificationEntry,
  type CVValidationResult,
} from "@apex-talent/utils/parsers";
