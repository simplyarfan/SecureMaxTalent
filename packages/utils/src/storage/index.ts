/**
 * OneDrive Storage Service
 *
 * Application-level file storage using Microsoft Graph API.
 * Uses Client Credentials flow (Application permissions) for backend file operations.
 *
 * Required Azure AD App Registration permissions:
 * - Files.ReadWrite.All (Application) - Read/write all files
 *
 * Folder Structure:
 * /TalentPool/
 *   /Candidates/{candidateId}/           - Registered candidate files
 *   /Applications/{jobId}/{visitorId}/   - Anonymous application files
 *
 * @module @apex-talent/utils/storage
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
const ONEDRIVE_USER_ID = process.env.ONEDRIVE_USER_ID || "";
const ONEDRIVE_ROOT_FOLDER = process.env.ONEDRIVE_ROOT_FOLDER || "/TalentPool";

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

export interface ConnectionTestResult {
  success: boolean;
  error?: string;
  userName?: string;
}

// ============================================
// Graph Client
// ============================================

let graphClient: Client | null = null;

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

  const credential = new ClientSecretCredential(
    MICROSOFT_TENANT_ID,
    MICROSOFT_CLIENT_ID,
    MICROSOFT_CLIENT_SECRET
  );

  const authProvider = new TokenCredentialAuthenticationProvider(credential, {
    scopes: GRAPH_SCOPES,
  });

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

  const segments = fullPath.split("/").filter(Boolean);
  let currentPath = "";

  for (const segment of segments) {
    const parentPath = currentPath || "root";
    currentPath = currentPath ? `${currentPath}/${segment}` : segment;

    try {
      await client
        .api(`/users/${ONEDRIVE_USER_ID}/drive/root:/${currentPath}`)
        .get();
    } catch {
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
// File Upload
// ============================================

const SIMPLE_UPLOAD_MAX_SIZE = 4 * 1024 * 1024; // 4MB
const CHUNK_SIZE = 10 * 1024 * 1024; // 10MB

/**
 * Upload a file to OneDrive
 * For files > 4MB, uses resumable upload session
 */
export async function uploadFile(
  buffer: Buffer,
  fileName: string,
  folderPath: string,
  mimeType: string = "application/octet-stream"
): Promise<UploadResult> {
  const client = getGraphClient();

  await ensureFolder(folderPath);

  const fullPath = `${ONEDRIVE_ROOT_FOLDER}${folderPath}/${fileName}`;
  const fileSize = buffer.length;

  let uploadResult;

  if (fileSize <= SIMPLE_UPLOAD_MAX_SIZE) {
    uploadResult = await client
      .api(`/users/${ONEDRIVE_USER_ID}/drive/root:/${fullPath}:/content`)
      .putStream(buffer);
  } else {
    uploadResult = await uploadLargeFile(client, fullPath, buffer, mimeType);
  }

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

async function uploadLargeFile(
  client: Client,
  fullPath: string,
  buffer: Buffer,
  mimeType: string
): Promise<{ id: string; name: string; size: number; webUrl: string; file?: { mimeType: string } }> {
  const uploadSession = await client
    .api(`/users/${ONEDRIVE_USER_ID}/drive/root:/${fullPath}:/createUploadSession`)
    .post({
      item: {
        "@microsoft.graph.conflictBehavior": "rename",
        name: fullPath.split("/").pop(),
      },
    });

  type FileResult = { id: string; name: string; size: number; webUrl: string; file?: { mimeType: string } };

  const uploadUrl = uploadSession.uploadUrl;
  const fileSize = buffer.length;
  let uploadResult: FileResult | null = null;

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

    const result = await response.json() as Partial<FileResult>;
    if (result.id && result.name && result.size !== undefined && result.webUrl) {
      uploadResult = result as FileResult;
    }
  }

  if (!uploadResult) {
    throw new Error("Upload completed but no file info returned");
  }

  return uploadResult;
}

/**
 * Upload file for a registered candidate
 */
export async function uploadCandidateFile(
  buffer: Buffer,
  fileName: string,
  candidateId: string,
  documentType: string = "cv",
  mimeType: string = "application/pdf"
): Promise<UploadResult> {
  const timestamp = new Date().toISOString().split("T")[0];
  const ext = fileName.split(".").pop() || "";
  const newFileName = `${documentType}_${timestamp}.${ext}`;

  const folderPath = `/Candidates/${candidateId}`;
  return uploadFile(buffer, newFileName, folderPath, mimeType);
}

/**
 * Upload file for an anonymous job application
 */
export async function uploadApplicationFile(
  buffer: Buffer,
  fileName: string,
  jobId: string,
  visitorId: string,
  documentType: string = "cv",
  mimeType: string = "application/pdf"
): Promise<UploadResult> {
  const timestamp = new Date().toISOString().split("T")[0];
  const ext = fileName.split(".").pop() || "";
  const newFileName = `${documentType}.${ext}`;

  const folderPath = `/Applications/${jobId}/${visitorId}_${timestamp}`;
  return uploadFile(buffer, newFileName, folderPath, mimeType);
}

// ============================================
// File Download/Access
// ============================================

/**
 * Get a temporary download URL for a file (valid ~1 hour)
 */
export async function getDownloadUrl(fileId: string): Promise<string> {
  const client = getGraphClient();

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
      .filter("file ne null")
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
    return [];
  }
}

// ============================================
// File Delete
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
    const folder = await client
      .api(`/users/${ONEDRIVE_USER_ID}/drive/root:/${folderPath}`)
      .get();

    await client
      .api(`/users/${ONEDRIVE_USER_ID}/drive/items/${folder.id}`)
      .delete();
  } catch {
    // Folder doesn't exist, nothing to delete
  }
}

// ============================================
// Utilities
// ============================================

/**
 * Test OneDrive connection
 */
export async function testConnection(): Promise<ConnectionTestResult> {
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

/**
 * Check if OneDrive is configured
 */
export function isOneDriveConfigured(): boolean {
  return Boolean(
    MICROSOFT_CLIENT_ID &&
    MICROSOFT_CLIENT_SECRET &&
    MICROSOFT_TENANT_ID &&
    ONEDRIVE_USER_ID
  );
}
