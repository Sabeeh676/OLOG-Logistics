import { randomUUID } from "crypto";
import { ApiError } from "@/lib/api/errors";
import { prisma } from "@/lib/prisma";
import { parseEmployeeDocumentDataUrl } from "@/lib/storage/employee-documents";

export const DB_STORAGE_PREFIX = "db://";

export function isDatabaseStoragePath(storagePath: string): boolean {
  return storagePath.startsWith(DB_STORAGE_PREFIX);
}

function storageKeyFromPath(storagePath: string): string {
  const key = storagePath.slice(DB_STORAGE_PREFIX.length);
  if (!key.startsWith("employee-docs/") || key.includes("..")) {
    throw new ApiError(400, "Invalid file path.");
  }
  return key;
}

export async function saveEmployeeDocumentFile(
  tenantId: string,
  employeeId: string,
  dataUrl: string,
  preferredName?: string
): Promise<{ storagePath: string; mimeType: string; fileSize: number; fileName: string }> {
  const { buffer, mime, ext } = parseEmployeeDocumentDataUrl(dataUrl);

  const safeBase =
    preferredName
      ?.replace(/[^\w.-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "document";
  const filename = `${safeBase}-${randomUUID().slice(0, 8)}.${ext}`;
  const storageKey = `employee-docs/${tenantId}/${employeeId}/${filename}`;

  const payload = Uint8Array.from(buffer);

  await prisma.employeeDocumentBlob.upsert({
    where: { storageKey },
    create: { storageKey, data: payload },
    update: { data: payload },
  });

  return {
    storagePath: `${DB_STORAGE_PREFIX}${storageKey}`,
    mimeType: mime,
    fileSize: buffer.length,
    fileName: filename,
  };
}

export async function readEmployeeDocumentFile(storagePath: string): Promise<Buffer> {
  const storageKey = storageKeyFromPath(storagePath);
  const row = await prisma.employeeDocumentBlob.findUnique({
    where: { storageKey },
  });

  if (!row) {
    throw new ApiError(404, "Document file not found.");
  }

  return Buffer.from(row.data);
}

export async function deleteEmployeeDocumentFile(storagePath: string): Promise<void> {
  const storageKey = storageKeyFromPath(storagePath);
  await prisma.employeeDocumentBlob.deleteMany({ where: { storageKey } });
}
