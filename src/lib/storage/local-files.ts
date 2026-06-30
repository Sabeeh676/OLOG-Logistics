import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";
import { randomUUID } from "crypto";
import { ApiError } from "@/lib/api/errors";

const UPLOAD_ROOT = path.join(process.cwd(), "uploads");
const MAX_BYTES = 2_500_000;

type ParsedDataUrl = {
  buffer: Buffer;
  mime: string;
  ext: string;
};

export function parseDataUrl(dataUrl: string): ParsedDataUrl {
  const match = dataUrl.match(/^data:(image\/[\w+.-]+)(;base64)?,([\s\S]+)$/);
  if (!match) {
    throw new ApiError(400, "Invalid image data.");
  }

  const mime = match[1];
  const isBase64 = Boolean(match[2]);
  const payload = match[3];
  const buffer = isBase64
    ? Buffer.from(payload, "base64")
    : Buffer.from(decodeURIComponent(payload), "utf8");

  if (buffer.length > MAX_BYTES) {
    throw new ApiError(400, "Image exceeds the 2.5 MB limit.");
  }

  const ext =
    mime === "image/png"
      ? "png"
      : mime === "image/jpeg"
        ? "jpg"
        : mime === "image/svg+xml"
          ? "svg"
          : null;

  if (!ext) {
    throw new ApiError(400, "Only PNG, JPEG, or SVG images are supported.");
  }

  return { buffer, mime, ext };
}

export async function saveTaskImage(
  tenantId: string,
  taskId: string,
  dataUrl: string,
  kind: "photo" | "signature"
): Promise<string> {
  const { buffer, ext } = parseDataUrl(dataUrl);
  const dir = path.join(UPLOAD_ROOT, "tasks", tenantId, taskId);
  await mkdir(dir, { recursive: true });
  const filename = `${kind}-${randomUUID()}.${ext}`;
  await writeFile(path.join(dir, filename), buffer);
  return `/api/v1/tasks/files/${tenantId}/${taskId}/${filename}`;
}

export function resolveTaskFilePath(
  tenantId: string,
  taskId: string,
  filename: string
): string {
  const safeName = path.basename(filename);
  const resolved = path.join(UPLOAD_ROOT, "tasks", tenantId, taskId, safeName);
  const root = path.join(UPLOAD_ROOT, "tasks", tenantId, taskId);

  if (!resolved.startsWith(root)) {
    throw new ApiError(400, "Invalid file path.");
  }

  return resolved;
}

export async function readTaskFile(
  tenantId: string,
  taskId: string,
  filename: string
): Promise<Buffer> {
  return readFile(resolveTaskFilePath(tenantId, taskId, filename));
}
