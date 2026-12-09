/**
 * OneDrive Storage Service
 *
 * Re-exports from shared @apex-talent/utils/storage package.
 * This file is kept for backwards compatibility with existing imports.
 *
 * @deprecated Import directly from '@apex-talent/utils/storage' instead
 */

export {
  // Upload operations
  uploadFile,
  uploadCandidateFile,
  uploadApplicationFile,
  ensureFolder,
  // Download operations
  getDownloadUrl,
  getFileInfo,
  downloadFile,
  listFiles,
  // Delete operations
  deleteFile,
  deleteCandidateFiles,
  // Utilities
  testConnection,
  getRootFolder,
  generateVisitorId,
  isOneDriveConfigured,
  isStorageConfigured,
  // Types
  type UploadResult,
  type FileInfo,
  type OneDriveError,
  type ConnectionTestResult,
} from "@apex-talent/utils/storage";
