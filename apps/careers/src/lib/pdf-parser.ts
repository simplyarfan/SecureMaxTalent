/**
 * PDF Parser
 *
 * Re-exports from shared @apex-talent/utils/parsers package.
 * This file is kept for backwards compatibility with existing imports.
 *
 * @deprecated Import directly from '@apex-talent/utils/parsers' instead
 */

export {
  extractTextFromPDF,
  extractTextFromDOCX,
  parseDocument,
  validateCVFile,
  getExtensionFromMimeType,
  getMimeTypeFromExtension,
  ALLOWED_CV_MIME_TYPES,
  MAX_CV_FILE_SIZE,
  type ParseResult,
  type ParseOptions,
} from "@apex-talent/utils/parsers";
