/**
 * Extra documents a candidate keeps on their profile (certificates, portfolio, references).
 * Kept in the account's additionalInfo JSON, so no schema change is needed.
 * The CV is stored separately and counts toward the limit.
 */
import { randomUUID } from "crypto";
import prisma from "@/lib/db";
import type { Prisma } from "@prisma/client";

export const MAX_PROFILE_FILES = 5;

export interface AccountDocument {
  id: string;
  name: string;
  storagePath: string;
  mimeType: string;
  size: number;
  uploadedAt: string;
}

type AdditionalInfo = Record<string, unknown> & { documents?: AccountDocument[] };

function isDocument(value: unknown): value is AccountDocument {
  if (!value || typeof value !== "object") return false;
  const d = value as Record<string, unknown>;
  return typeof d.id === "string" && typeof d.name === "string" && typeof d.storagePath === "string";
}

export async function readAccountDocuments(accountId: string): Promise<{
  info: AdditionalInfo;
  documents: AccountDocument[];
  hasCv: boolean;
}> {
  const account = await prisma.candidateAccount.findUnique({
    where: { id: accountId },
    select: { additionalInfo: true, resumeStoragePath: true },
  });
  const info: AdditionalInfo =
    account?.additionalInfo && typeof account.additionalInfo === "object" && !Array.isArray(account.additionalInfo)
      ? (account.additionalInfo as AdditionalInfo)
      : {};
  const documents = Array.isArray(info.documents) ? info.documents.filter(isDocument) : [];
  return { info, documents, hasCv: !!account?.resumeStoragePath };
}

export async function writeAccountDocuments(accountId: string, info: AdditionalInfo, documents: AccountDocument[]): Promise<void> {
  await prisma.candidateAccount.update({
    where: { id: accountId },
    data: { additionalInfo: { ...info, documents } as unknown as Prisma.InputJsonValue },
  });
}

export function newDocumentId(): string {
  return randomUUID();
}

/** Public shape: never hand the storage path to the browser. */
export function toPublicDocument(d: AccountDocument) {
  return {
    id: d.id,
    name: d.name,
    size: d.size,
    uploadedAt: d.uploadedAt,
    url: `/api/portal/my-profile/documents/${d.id}/file`,
  };
}
