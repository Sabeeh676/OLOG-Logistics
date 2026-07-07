import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";
import { randomUUID } from "crypto";
import { ApiError } from "@/lib/api/errors";
import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";
import { parseDataUrl } from "@/lib/storage/local-files";

const UPLOAD_ROOT = path.join(process.cwd(), "uploads");
const STORAGE_KEY_PREFIX = "inspection-photos/";

function isS3StorageEnabled(): boolean {
  return env.storage.provider === "s3" && Boolean(env.storage.bucket);
}

function shouldUseDatabaseStorage(): boolean {
  if (env.storage.provider === "db") {
    return true;
  }

  if (isS3StorageEnabled()) {
    return false;
  }

  return (
    process.env.NETLIFY === "true" ||
    process.env.VERCEL === "1" ||
    Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME)
  );
}

function inspectionPhotoApiPath(
  tenantId: string,
  inspectionId: string,
  filename: string
): string {
  return `/api/v1/vehicle-inspections/files/${tenantId}/${inspectionId}/${filename}`;
}

function contentTypeFromFilename(filename: string): string {
  const ext = filename.split(".").pop()?.toLowerCase();
  if (ext === "png") return "image/png";
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "svg") return "image/svg+xml";
  return "application/octet-stream";
}

async function saveInspectionPhotoToDatabase(
  tenantId: string,
  inspectionId: string,
  dataUrl: string
): Promise<string> {
  const { buffer, ext } = parseDataUrl(dataUrl);
  const filename = `photo-${randomUUID()}.${ext}`;
  const storageKey = `${STORAGE_KEY_PREFIX}${tenantId}/${inspectionId}/${filename}`;

  await prisma.employeeDocumentBlob.upsert({
    where: { storageKey },
    create: { storageKey, data: Uint8Array.from(buffer) },
    update: { data: Uint8Array.from(buffer) },
  });

  return filename;
}

async function readInspectionPhotoFromDatabase(
  tenantId: string,
  inspectionId: string,
  filename: string
): Promise<Buffer> {
  const storageKey = `${STORAGE_KEY_PREFIX}${tenantId}/${inspectionId}/${path.basename(filename)}`;
  const row = await prisma.employeeDocumentBlob.findUnique({
    where: { storageKey },
  });

  if (!row) {
    throw new ApiError(404, "Inspection photo not found.");
  }

  return Buffer.from(row.data);
}

export async function saveInspectionPhoto(
  tenantId: string,
  inspectionId: string,
  dataUrl: string
): Promise<string> {
  if (shouldUseDatabaseStorage()) {
    const filename = await saveInspectionPhotoToDatabase(tenantId, inspectionId, dataUrl);
    return inspectionPhotoApiPath(tenantId, inspectionId, filename);
  }

  const { buffer, ext } = parseDataUrl(dataUrl);
  const filename = `photo-${randomUUID()}.${ext}`;
  const dir = path.join(UPLOAD_ROOT, STORAGE_KEY_PREFIX, tenantId, inspectionId);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, filename), buffer);

  return inspectionPhotoApiPath(tenantId, inspectionId, filename);
}

function resolveLocalInspectionPhotoPath(
  tenantId: string,
  inspectionId: string,
  filename: string
): string {
  const safeName = path.basename(filename);
  const resolved = path.join(
    UPLOAD_ROOT,
    STORAGE_KEY_PREFIX,
    tenantId,
    inspectionId,
    safeName
  );
  const root = path.join(UPLOAD_ROOT, STORAGE_KEY_PREFIX, tenantId, inspectionId);

  if (!resolved.startsWith(root)) {
    throw new ApiError(400, "Invalid file path.");
  }

  return resolved;
}

export async function readInspectionPhoto(
  tenantId: string,
  inspectionId: string,
  filename: string
): Promise<{ buffer: Buffer; contentType: string }> {
  const safeName = path.basename(filename);

  const buffer = shouldUseDatabaseStorage()
    ? await readInspectionPhotoFromDatabase(tenantId, inspectionId, safeName)
    : await readFile(resolveLocalInspectionPhotoPath(tenantId, inspectionId, safeName));

  return {
    buffer,
    contentType: contentTypeFromFilename(safeName),
  };
}
