import { mkdir, readFile, unlink, writeFile } from "fs/promises";
import path from "path";
import { randomUUID } from "crypto";
import { ApiError } from "@/lib/api/errors";

const UPLOAD_ROOT = path.join(process.cwd(), "uploads");
const MAX_BYTES = 5_000_000;

const ALLOWED_MIME: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "application/pdf": "pdf",
};

type ParsedDocument = {
  buffer: Buffer;
  mime: string;
  ext: string;
};

export type ParsedEmployeeDocument = ParsedDocument;

export function parseEmployeeDocumentDataUrl(dataUrl: string): ParsedDocument {
  const match = dataUrl.match(
    /^data:((?:image\/(?:png|jpeg)|application\/pdf))(?:;base64)?,([\s\S]+)$/
  );

  if (!match) {
    throw new ApiError(400, "Invalid file data. Use PDF, PNG, or JPEG.");
  }

  const mime = match[1];
  const payload = match[2];
  const buffer = Buffer.from(payload, "base64");

  if (buffer.length > MAX_BYTES) {
    throw new ApiError(400, "File exceeds the 5 MB limit.");
  }

  const ext = ALLOWED_MIME[mime];
  if (!ext) {
    throw new ApiError(400, "Only PDF, PNG, or JPEG files are supported.");
  }

  return { buffer, mime, ext };
}

export async function saveEmployeeDocumentFile(
  tenantId: string,
  employeeId: string,
  dataUrl: string,
  preferredName?: string
): Promise<{ storagePath: string; mimeType: string; fileSize: number; fileName: string }> {
  const { buffer, mime, ext } = parseEmployeeDocumentDataUrl(dataUrl);
  const dir = path.join(UPLOAD_ROOT, "employee-docs", tenantId, employeeId);
  await mkdir(dir, { recursive: true });

  const safeBase =
    preferredName
      ?.replace(/[^\w.-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "document";
  const filename = `${safeBase}-${randomUUID().slice(0, 8)}.${ext}`;
  const absolutePath = path.join(dir, filename);
  await writeFile(absolutePath, buffer);

  return {
    storagePath: path.join("employee-docs", tenantId, employeeId, filename),
    mimeType: mime,
    fileSize: buffer.length,
    fileName: filename,
  };
}

export function resolveEmployeeDocumentPath(storagePath: string): string {
  const normalized = storagePath.replace(/\\/g, "/");
  if (normalized.includes("..")) {
    throw new ApiError(400, "Invalid file path.");
  }

  const resolved = path.join(UPLOAD_ROOT, normalized);
  const root = path.join(UPLOAD_ROOT, "employee-docs");

  if (!resolved.startsWith(root)) {
    throw new ApiError(400, "Invalid file path.");
  }

  return resolved;
}

export async function readEmployeeDocumentFile(storagePath: string): Promise<Buffer> {
  return readFile(resolveEmployeeDocumentPath(storagePath));
}

export async function deleteEmployeeDocumentFile(storagePath: string): Promise<void> {
  const absolutePath = resolveEmployeeDocumentPath(storagePath);
  await unlink(absolutePath);
}
