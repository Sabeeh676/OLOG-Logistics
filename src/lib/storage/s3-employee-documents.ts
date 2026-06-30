import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { randomUUID } from "crypto";
import { ApiError } from "@/lib/api/errors";
import { env } from "@/lib/env";
import {
  parseEmployeeDocumentDataUrl,
  type ParsedEmployeeDocument,
} from "@/lib/storage/employee-documents";

function getS3Client(): S3Client {
  const region = env.storage.region || "us-east-1";
  return new S3Client({ region });
}

function getBucket(): string {
  const bucket = env.storage.bucket;
  if (!bucket) {
    throw new ApiError(500, "STORAGE_BUCKET is required when STORAGE_PROVIDER=s3.");
  }
  return bucket;
}

function assertSafeKey(storagePath: string): string {
  const normalized = storagePath.replace(/\\/g, "/");
  if (normalized.includes("..") || !normalized.startsWith("employee-docs/")) {
    throw new ApiError(400, "Invalid file path.");
  }
  return normalized;
}

async function streamToBuffer(body: unknown): Promise<Buffer> {
  if (!body) {
    throw new ApiError(404, "Document file not found.");
  }

  if (Buffer.isBuffer(body)) {
    return body;
  }

  if (body instanceof Uint8Array) {
    return Buffer.from(body);
  }

  if (typeof body === "object" && body !== null && "transformToByteArray" in body) {
    const bytes = await (
      body as { transformToByteArray: () => Promise<Uint8Array> }
    ).transformToByteArray();
    return Buffer.from(bytes);
  }

  const chunks: Buffer[] = [];
  for await (const chunk of body as AsyncIterable<Uint8Array>) {
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

export async function saveEmployeeDocumentFile(
  tenantId: string,
  employeeId: string,
  dataUrl: string,
  preferredName?: string
): Promise<{ storagePath: string; mimeType: string; fileSize: number; fileName: string }> {
  const { buffer, mime, ext }: ParsedEmployeeDocument =
    parseEmployeeDocumentDataUrl(dataUrl);

  const safeBase =
    preferredName
      ?.replace(/[^\w.-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "document";
  const filename = `${safeBase}-${randomUUID().slice(0, 8)}.${ext}`;
  const storagePath = `employee-docs/${tenantId}/${employeeId}/${filename}`;

  await getS3Client().send(
    new PutObjectCommand({
      Bucket: getBucket(),
      Key: storagePath,
      Body: buffer,
      ContentType: mime,
      ContentLength: buffer.length,
    })
  );

  return {
    storagePath,
    mimeType: mime,
    fileSize: buffer.length,
    fileName: filename,
  };
}

export async function readEmployeeDocumentFile(storagePath: string): Promise<Buffer> {
  const key = assertSafeKey(storagePath);
  const response = await getS3Client().send(
    new GetObjectCommand({
      Bucket: getBucket(),
      Key: key,
    })
  );

  return streamToBuffer(response.Body);
}

export async function deleteEmployeeDocumentFile(storagePath: string): Promise<void> {
  const key = assertSafeKey(storagePath);
  await getS3Client().send(
    new DeleteObjectCommand({
      Bucket: getBucket(),
      Key: key,
    })
  );
}
