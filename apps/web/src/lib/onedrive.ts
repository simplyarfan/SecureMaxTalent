/**
 * OneDrive Service - Application-level file storage using Microsoft Graph API
 * Uses Client Credentials flow (Application permissions) for backend file operations
 *
 * Required Azure AD App Registration permissions:
 * - Files.ReadWrite.All (Application) - Read/write all files
 *
 * Folder Structure:
 * /TalentPool/
 *   /Candidates/{candidateId}/     - Registered candidate files
 *   /Applications/{jobId}/{visitorId}/ - Anonymous application files
 */

import { ClientSecretCredential } from "@azure/identity";
import { Client } from "@microsoft/microsoft-graph-client";
import { TokenCredentialAuthenticationProvider } from "@microsoft/microsoft-graph-client/authProviders/azureTokenCredentials";

// ============================================
// Configuration
// ============================================

const MICROSOFT_CLIENT_ID = process.env.MICROSOFT_CLIENT_ID || "";
const MICROSOFT_CLIENT_SECRET = process.env.MICROSOFT_CLIENT_SECRET || "";
const MICROSOFT_TENANT_ID = process.env.MICROSOFT_TENANT_ID || "";
const ONEDRIVE_USER_ID = process.env.ONEDRIVE_USER_ID || ""; // User ID or UPN of the OneDrive owner
const ONEDRIVE_ROOT_FOLDER = process.env.ONEDRIVE_ROOT_FOLDER || "/TalentPool";

// Microsoft Graph API scopes for application permissions
const GRAPH_SCOPES = ["https://graph.microsoft.com/.default"];

// ============================================
// Types
// ============================================

export interface UploadResult {
  fileId: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  webUrl: string;
  downloadUrl: string;
  folderPath: string;
}

export interface FileInfo {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  webUrl: string;
  createdDateTime: string;
  lastModifiedDateTime: string;
}

export interface OneDriveError {
  code: string;
  message: string;
}

// ============================================
// Graph Client Initialization
// ============================================

let graphClient: Client | null = null;

/**
 * Get or create Microsoft Graph client with application credentials
 */
function getGraphClient(): Client {
  if (graphClient) {
    return graphClient;
  }

  if (!MICROSOFT_CLIENT_ID || !MICROSOFT_CLIENT_SECRET || !MICROSOFT_TENANT_ID) {
    throw new Error(
      "Missing Microsoft credentials. Set MICROSOFT_CLIENT_ID, MICROSOFT_CLIENT_SECRET, and MICROSOFT_TENANT_ID environment variables."
    );
  }

  if (!ONEDRIVE_USER_ID) {
    throw new Error(
      "Missing OneDrive user ID. Set ONEDRIVE_USER_ID environment variable to the User ID or UPN of the OneDrive owner."
    );
  }

  // Create credential using Client Credentials flow
  const credential = new ClientSecretCredential(
    MICROSOFT_TENANT_ID,
    MICROSOFT_CLIENT_ID,
    MICROSOFT_CLIENT_SECRET
  );

  // Create authentication provider
  const authProvider = new TokenCredentialAuthenticationProvider(credential, {
    scopes: GRAPH_SCOPES,
  });

  // Create Graph client
  graphClient = Client.initWithMiddleware({
    authProvider,
  });

  return graphClient;
}

// ============================================
// Folder Operations
// ============================================

/**
 * Ensure a folder exists in OneDrive, creating it if necessary
 * @param folderPath - Path relative to root folder (e.g., "/Candidates/123")
 */
export async function ensureFolder(folderPath: string): Promise<string> {
  const client = getGraphClient();
  const fullPath = `${ONEDRIVE_ROOT_FOLDER}${folderPath}`;

  // Split path into segments and create each level
  const segments = fullPath.split("/").filter(Boolean);
  let currentPath = "";

  for (const segment of segments) {
    const parentPath = currentPath || "root";
    currentPath = currentPath ? `${currentPath}/${segment}` : segment;

    try {
      // Check if folder exists
      await client
        .api(`/users/${ONEDRIVE_USER_ID}/drive/root:/${currentPath}`)
        .get();
    } catch {
      // Folder doesn't exist, create it
      try {
        const parentApi =
          parentPath === "root"
            ? `/users/${ONEDRIVE_USER_ID}/drive/root/children`
            : `/users/${ONEDRIVE_USER_ID}/drive/root:/${parentPath}:/children`;

        await client.api(parentApi).post({
          name: segment,
          folder: {},
          "@microsoft.graph.conflictBehavior": "fail",
        });

        console.log(`Created folder: ${currentPath}`);
      } catch (createError: unknown) {
        // Check if error is because folder already exists (race condition)
        const errorCode = (createError as { code?: string })?.code;
        if (errorCode !== "nameAlreadyExists") {
          throw createError;
        }
      }
    }
  }

  return fullPath;
}

// ============================================
// File Upload Operations
// ============================================

/**
 * Upload a file to OneDrive
 * For files > 4MB, uses resumable upload session
 *
 * @param buffer - File content as Buffer
 * @param fileName - Name of the file
 * @param folderPath - Path relative to root folder (e.g., "/Candidates/123")
 * @param mimeType - MIME type of the file (e.g., "application/pdf")
 */
export async function uploadFile(
  buffer: Buffer,
  fileName: string,
  folderPath: string,
  mimeType: string = "application/octet-stream"
): Promise<UploadResult> {
  const client = getGraphClient();

  // Ensure folder exists
  await ensureFolder(folderPath);

  const fullPath = `${ONEDRIVE_ROOT_FOLDER}${folderPath}/${fileName}`;
  const fileSize = buffer.length;

  // For files <= 4MB, use simple upload
  // For larger files, use upload session (resumable upload)
  const SIMPLE_UPLOAD_MAX_SIZE = 4 * 1024 * 1024; // 4MB

  let uploadResult;

  if (fileSize <= SIMPLE_UPLOAD_MAX_SIZE) {
    // Simple upload for small files
    uploadResult = await client
      .api(`/users/${ONEDRIVE_USER_ID}/drive/root:/${fullPath}:/content`)
      .putStream(buffer);
  } else {
    // Large file upload using upload session
    uploadResult = await uploadLargeFile(client, fullPath, buffer, mimeType);
  }

  // Get download URL
  const downloadUrl = await getDownloadUrl(uploadResult.id);

  return {
    fileId: uploadResult.id,
    fileName: uploadResult.name,
    fileSize: uploadResult.size,
    mimeType: uploadResult.file?.mimeType || mimeType,
    webUrl: uploadResult.webUrl,
    downloadUrl,
    folderPath,
  };
}

/**
 * Upload large file using resumable upload session
 */
async function uploadLargeFile(
  client: Client,
  fullPath: string,
  buffer: Buffer,
  mimeType: string
): Promise<{ id: string; name: string; size: number; webUrl: string; file?: { mimeType: string } }> {
  // Create upload session
  const uploadSession = await client
    .api(`/users/${ONEDRIVE_USER_ID}/drive/root:/${fullPath}:/createUploadSession`)
    .post({
      item: {
        "@microsoft.graph.conflictBehavior": "rename",
        name: fullPath.split("/").pop(),
      },
    });

  const uploadUrl = uploadSession.uploadUrl;
  const fileSize = buffer.length;

  // Upload in chunks of 10MB
  const CHUNK_SIZE = 10 * 1024 * 1024;
  let uploadResult = null;

  for (let offset = 0; offset < fileSize; offset += CHUNK_SIZE) {
    const end = Math.min(offset + CHUNK_SIZE, fileSize);
    const chunk = buffer.slice(offset, end);

    const response = await fetch(uploadUrl, {
      method: "PUT",
      headers: {
        "Content-Length": String(chunk.length),
        "Content-Range": `bytes ${offset}-${end - 1}/${fileSize}`,
        "Content-Type": mimeType,
      },
      body: chunk,
    });

    if (!response.ok) {
      throw new Error(`Upload failed at offset ${offset}: ${response.statusText}`);
    }

    const result = await response.json();

    // Last chunk returns the completed file info
    if (result.id) {
      uploadResult = result;
    }
  }

  if (!uploadResult) {
    throw new Error("Upload completed but no file info returned");
  }

  return uploadResult;
}

/**
 * Upload file for a candidate
 * @param buffer - File content
 * @param fileName - Original file name
 * @param candidateId - Candidate ID
 * @param documentType - Type of document (cv, cover_letter, etc.)
 */
export async function uploadCandidateFile(
  buffer: Buffer,
  fileName: string,
  candidateId: string,
  documentType: string = "cv",
  mimeType: string = "application/pdf"
): Promise<UploadResult> {
  // Add timestamp to avoid overwrites
  const timestamp = new Date().toISOString().split("T")[0];
  const ext = fileName.split(".").pop() || "";
  const newFileName = `${documentType}_${timestamp}.${ext}`;

  const folderPath = `/Candidates/${candidateId}`;
  return uploadFile(buffer, newFileName, folderPath, mimeType);
}

/**
 * Upload file for an anonymous application
 * @param buffer - File content
 * @param fileName - Original file name
 * @param jobId - Job ID
 * @param visitorId - Unique visitor/session ID
 * @param documentType - Type of document (cv, cover_letter, etc.)
 */
export async function uploadApplicationFile(
  buffer: Buffer,
  fileName: string,
  jobId: string,
  visitorId: string,
  documentType: string = "cv",
  mimeType: string = "application/pdf"
): Promise<UploadResult> {
  // Create unique folder for this application
  const timestamp = new Date().toISOString().split("T")[0];
  const ext = fileName.split(".").pop() || "";
  const newFileName = `${documentType}.${ext}`;

  const folderPath = `/Applications/${jobId}/${visitorId}_${timestamp}`;
  return uploadFile(buffer, newFileName, folderPath, mimeType);
}

// ============================================
// File Download/Access Operations
// ============================================

/**
 * Get a temporary download URL for a file
 * These URLs are valid for a short period (typically 1 hour)
 */
export async function getDownloadUrl(fileId: string): Promise<string> {
  const client = getGraphClient();

  // Get the download URL from the @microsoft.graph.downloadUrl property
  const response = await client
    .api(`/users/${ONEDRIVE_USER_ID}/drive/items/${fileId}`)
    .select("@microsoft.graph.downloadUrl")
    .get();

  return response["@microsoft.graph.downloadUrl"];
}

/**
 * Get file metadata by ID
 */
export async function getFileInfo(fileId: string): Promise<FileInfo> {
  const client = getGraphClient();

  const response = await client
    .api(`/users/${ONEDRIVE_USER_ID}/drive/items/${fileId}`)
    .get();

  return {
    id: response.id,
    name: response.name,
    size: response.size,
    mimeType: response.file?.mimeType || "application/octet-stream",
    webUrl: response.webUrl,
    createdDateTime: response.createdDateTime,
    lastModifiedDateTime: response.lastModifiedDateTime,
  };
}

/**
 * Get file content as Buffer
 */
export async function downloadFile(fileId: string): Promise<Buffer> {
  const downloadUrl = await getDownloadUrl(fileId);

  const response = await fetch(downloadUrl);
  if (!response.ok) {
    throw new Error(`Failed to download file: ${response.statusText}`);
  }

  const arrayBuffer = await response.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

/**
 * List files in a folder
 */
export async function listFiles(folderPath: string): Promise<FileInfo[]> {
  const client = getGraphClient();
  const fullPath = `${ONEDRIVE_ROOT_FOLDER}${folderPath}`;

  try {
    const response = await client
      .api(`/users/${ONEDRIVE_USER_ID}/drive/root:/${fullPath}:/children`)
      .filter("file ne null") // Only files, not folders
      .get();

    return (response.value || []).map((item: {
      id: string;
      name: string;
      size: number;
      file?: { mimeType: string };
      webUrl: string;
      createdDateTime: string;
      lastModifiedDateTime: string;
    }) => ({
      id: item.id,
      name: item.name,
      size: item.size,
      mimeType: item.file?.mimeType || "application/octet-stream",
      webUrl: item.webUrl,
      createdDateTime: item.createdDateTime,
      lastModifiedDateTime: item.lastModifiedDateTime,
    }));
  } catch {
    // Folder doesn't exist
    return [];
  }
}

// ============================================
// File Delete Operations
// ============================================

/**
 * Delete a file by ID
 */
export async function deleteFile(fileId: string): Promise<void> {
  const client = getGraphClient();

  await client.api(`/users/${ONEDRIVE_USER_ID}/drive/items/${fileId}`).delete();
}

/**
 * Delete all files for a candidate
 */
export async function deleteCandidateFiles(candidateId: string): Promise<void> {
  const client = getGraphClient();
  const folderPath = `${ONEDRIVE_ROOT_FOLDER}/Candidates/${candidateId}`;

  try {
    // Get folder ID first
    const folder = await client
      .api(`/users/${ONEDRIVE_USER_ID}/drive/root:/${folderPath}`)
      .get();

    // Delete entire folder
    await client
      .api(`/users/${ONEDRIVE_USER_ID}/drive/items/${folder.id}`)
      .delete();
  } catch {
    // Folder doesn't exist, nothing to delete
  }
}

// ============================================
// Utility Functions
// ============================================

/**
 * Check if OneDrive is configured and accessible
 */
export async function testConnection(): Promise<{
  success: boolean;
  error?: string;
  userName?: string;
}> {
  if (!MICROSOFT_CLIENT_ID || !MICROSOFT_CLIENT_SECRET || !MICROSOFT_TENANT_ID) {
    return {
      success: false,
      error: "Missing Microsoft credentials environment variables",
    };
  }

  if (!ONEDRIVE_USER_ID) {
    return {
      success: false,
      error: "Missing ONEDRIVE_USER_ID environment variable",
    };
  }

  try {
    const client = getGraphClient();

    // Test access to the user's drive
    const response = await client
      .api(`/users/${ONEDRIVE_USER_ID}/drive`)
      .get();

    return {
      success: true,
      userName: response.owner?.user?.displayName || ONEDRIVE_USER_ID,
    };
  } catch (error: unknown) {
    console.error("OneDrive connection test failed:", error);
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    return {
      success: false,
      error: `Failed to connect to OneDrive: ${errorMessage}`,
    };
  }
}

/**
 * Get the configured root folder path
 */
export function getRootFolder(): string {
  return ONEDRIVE_ROOT_FOLDER;
}

/**
 * Generate a unique visitor ID for anonymous applications
 */
export function generateVisitorId(): string {
  return `v_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
}
