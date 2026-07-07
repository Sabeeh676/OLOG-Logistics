import { env } from "@/lib/env";
import * as db from "@/lib/storage/db-employee-documents";
import * as local from "@/lib/storage/employee-documents";
import * as s3 from "@/lib/storage/s3-employee-documents";

export { parseEmployeeDocumentDataUrl } from "@/lib/storage/employee-documents";
export { isDatabaseStoragePath } from "@/lib/storage/db-employee-documents";

function isS3StorageEnabled(): boolean {
  return env.storage.provider === "s3" && Boolean(env.storage.bucket);
}

/** Serverless hosts cannot persist files on the app filesystem — store in Postgres instead. */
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

export async function saveEmployeeDocumentFile(
  tenantId: string,
  employeeId: string,
  dataUrl: string,
  preferredName?: string
): Promise<{ storagePath: string; mimeType: string; fileSize: number; fileName: string }> {
  if (isS3StorageEnabled()) {
    return s3.saveEmployeeDocumentFile(tenantId, employeeId, dataUrl, preferredName);
  }

  if (shouldUseDatabaseStorage()) {
    return db.saveEmployeeDocumentFile(tenantId, employeeId, dataUrl, preferredName);
  }

  return local.saveEmployeeDocumentFile(tenantId, employeeId, dataUrl, preferredName);
}

export async function readEmployeeDocumentFile(storagePath: string): Promise<Buffer> {
  if (db.isDatabaseStoragePath(storagePath)) {
    return db.readEmployeeDocumentFile(storagePath);
  }

  if (isS3StorageEnabled()) {
    return s3.readEmployeeDocumentFile(storagePath);
  }

  return local.readEmployeeDocumentFile(storagePath);
}

export async function deleteEmployeeDocumentFile(storagePath: string): Promise<void> {
  if (db.isDatabaseStoragePath(storagePath)) {
    return db.deleteEmployeeDocumentFile(storagePath);
  }

  if (isS3StorageEnabled()) {
    return s3.deleteEmployeeDocumentFile(storagePath);
  }

  return local.deleteEmployeeDocumentFile(storagePath);
}
