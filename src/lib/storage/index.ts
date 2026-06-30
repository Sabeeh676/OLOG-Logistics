import { env } from "@/lib/env";
import * as local from "@/lib/storage/employee-documents";
import * as s3 from "@/lib/storage/s3-employee-documents";

export { parseEmployeeDocumentDataUrl } from "@/lib/storage/employee-documents";

function useS3Storage(): boolean {
  return env.storage.provider === "s3" && Boolean(env.storage.bucket);
}

export async function saveEmployeeDocumentFile(
  tenantId: string,
  employeeId: string,
  dataUrl: string,
  preferredName?: string
): Promise<{ storagePath: string; mimeType: string; fileSize: number; fileName: string }> {
  if (useS3Storage()) {
    return s3.saveEmployeeDocumentFile(tenantId, employeeId, dataUrl, preferredName);
  }
  return local.saveEmployeeDocumentFile(tenantId, employeeId, dataUrl, preferredName);
}

export async function readEmployeeDocumentFile(storagePath: string): Promise<Buffer> {
  if (useS3Storage()) {
    return s3.readEmployeeDocumentFile(storagePath);
  }
  return local.readEmployeeDocumentFile(storagePath);
}

export async function deleteEmployeeDocumentFile(storagePath: string): Promise<void> {
  if (useS3Storage()) {
    return s3.deleteEmployeeDocumentFile(storagePath);
  }
  return local.deleteEmployeeDocumentFile(storagePath);
}
