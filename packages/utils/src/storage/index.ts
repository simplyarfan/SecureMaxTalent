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

import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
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
// Local development storage
// ============================================
//
// For local development without Microsoft credentials, files can be kept on
// disk by setting LOCAL_FILE_STORAGE_DIR. It is ignored in production and
// whenever OneDrive is configured, so it can never replace real storage.

const LOCAL_ID_PREFIX = "local_";

function localStorageDir(): string | null {
  const dir = process.env.LOCAL_FILE_STORAGE_DIR;
  if (!dir || process.env.NODE_ENV === "production" || isOneDriveConfigured()) {
    return null;
  }
  return dir;
}

function isLocalFileId(fileId: string): boolean {
  return fileId.startsWith(LOCAL_ID_PREFIX) && /^local_[0-9a-f-]{36}$/.test(fileId);
}

interface LocalFileMeta {
  name: string;
  mimeType: string;
  folderPath: string;
  createdAt: string;
}

function localPaths(dir: string, fileId: string) {
  return { data: join(dir, `${fileId}.bin`), meta: join(dir, `${fileId}.json`) };
}

async function localUpload(
  dir: string,
  buffer: Buffer,
  fileName: string,
  folderPath: string,
  mimeType: string
): Promise<UploadResult> {
  await mkdir(dir, { recursive: true });
  const fileId = `${LOCAL_ID_PREFIX}${randomUUID()}`;
  const paths = localPaths(dir, fileId);
  const meta: LocalFileMeta = { name: fileName, mimeType, folderPath, createdAt: new Date().toISOString() };
  await writeFile(paths.data, buffer);
  await writeFile(paths.meta, JSON.stringify(meta));
  return {
    fileId,
    fileName,
    fileSize: buffer.length,
    mimeType,
    webUrl: "",
    downloadUrl: "",
    folderPath,
  };
}

async function localMeta(dir: string, fileId: string): Promise<LocalFileMeta> {
  return JSON.parse(await readFile(localPaths(dir, fileId).meta, "utf8")) as LocalFileMeta;
}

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

type UploadedItem = {
  id: string;
  name: string;
  size: number;
  webUrl: string;
  file?: { mimeType: string };
  "@microsoft.graph.downloadUrl"?: string;
};

/** Folders this server instance has already made, so they aren't checked again. */
const knownFolders = new Set<string>();

function isNotFound(error: unknown): boolean {
  const e = error as { statusCode?: number; code?: string } | null;
  return e?.statusCode === 404 || e?.code === "itemNotFound";
}

/**
 * Upload a file to OneDrive
 * For files > 4MB, uses resumable upload session
 *
 * Uploading by path makes any missing folders on the way, so the upload is
 * tried first and the folders are only walked if OneDrive says one is missing.
 * Each extra round trip to Microsoft Graph adds noticeable time to a submit.
 */
export async function uploadFile(
  buffer: Buffer,
  fileName: string,
  folderPath: string,
  mimeType: string = "application/octet-stream"
): Promise<UploadResult> {
  const localDir = localStorageDir();
  if (localDir) return localUpload(localDir, buffer, fileName, folderPath, mimeType);

  const client = getGraphClient();
  const fullPath = `${ONEDRIVE_ROOT_FOLDER}${folderPath}/${fileName}`;
  const fileSize = buffer.length;

  const send = (): Promise<UploadedItem> =>
    fileSize <= SIMPLE_UPLOAD_MAX_SIZE
      ? client.api(`/users/${ONEDRIVE_USER_ID}/drive/root:/${fullPath}:/content`).putStream(buffer)
      : uploadLargeFile(client, fullPath, buffer, mimeType);

  let uploadResult: UploadedItem;
  try {
    uploadResult = await send();
  } catch (error) {
    if (!isNotFound(error) || knownFolders.has(folderPath)) throw error;
    await ensureFolder(folderPath);
    knownFolders.add(folderPath);
    uploadResult = await send();
  }

  // The upload reply usually carries a download link already; only ask for one if not.
  const downloadUrl = uploadResult["@microsoft.graph.downloadUrl"] ?? (await getDownloadUrl(uploadResult.id));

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
): Promise<UploadedItem> {
  const uploadSession = await client
    .api(`/users/${ONEDRIVE_USER_ID}/drive/root:/${fullPath}:/createUploadSession`)
    .post({
      item: {
        "@microsoft.graph.conflictBehavior": "rename",
        name: fullPath.split("/").pop(),
      },
    });

  type FileResult = UploadedItem;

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
  if (isLocalFileId(fileId) && localStorageDir()) {
    throw new Error("Local development files have no download URL; use downloadFile");
  }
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
  const localDir = localStorageDir();
  if (localDir && isLocalFileId(fileId)) {
    const meta = await localMeta(localDir, fileId);
    const info = await stat(localPaths(localDir, fileId).data);
    return {
      id: fileId,
      name: meta.name,
      size: info.size,
      mimeType: meta.mimeType,
      webUrl: "",
      createdDateTime: meta.createdAt,
      lastModifiedDateTime: meta.createdAt,
    };
  }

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
  const localDir = localStorageDir();
  if (localDir && isLocalFileId(fileId)) {
    return readFile(localPaths(localDir, fileId).data);
  }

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
  const localDir = localStorageDir();
  if (localDir && isLocalFileId(fileId)) {
    const paths = localPaths(localDir, fileId);
    await rm(paths.data, { force: true });
    await rm(paths.meta, { force: true });
    return;
  }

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
 * Check if file storage is available: OneDrive, or local disk in development
 */
export function isStorageConfigured(): boolean {
  return isOneDriveConfigured() || localStorageDir() !== null;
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
