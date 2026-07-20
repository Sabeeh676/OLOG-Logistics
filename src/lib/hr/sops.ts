import { ApiError } from "@/lib/api/errors";
import { ensureCompanySopsSchema } from "@/lib/db/ensure-company-sops-schema";
import { prisma } from "@/lib/prisma";
import {
  deleteEmployeeDocumentFile,
  parseEmployeeDocumentDataUrl,
  saveEmployeeDocumentFile,
} from "@/lib/storage/index";
import { withTenant } from "@/lib/tenant/context";

/** Reuse employee-doc storage under a reserved virtual folder. */
const SOP_STORAGE_EMPLOYEE_ID = "__company_sops__";

export type CompanySopRecord = {
  id: string;
  tenantId: string;
  title: string;
  description: string | null;
  fileName: string;
  mimeType: string;
  fileSize: number;
  downloadUrl: string;
  uploadedByUserId: string;
  uploadedByName: string | null;
  createdAt: string;
  updatedAt: string;
};

function serializeSop(row: {
  id: string;
  tenantId: string;
  title: string;
  description: string | null;
  fileName: string;
  mimeType: string;
  fileSize: number;
  uploadedByUserId: string;
  createdAt: Date;
  updatedAt: Date;
  uploadedBy?: { email: string; employee?: { firstName: string; lastName: string } | null };
}): CompanySopRecord {
  const employee = row.uploadedBy?.employee;
  const uploadedByName = employee
    ? `${employee.firstName} ${employee.lastName}`.trim()
    : row.uploadedBy?.email ?? null;

  return {
    id: row.id,
    tenantId: row.tenantId,
    title: row.title,
    description: row.description,
    fileName: row.fileName,
    mimeType: row.mimeType,
    fileSize: row.fileSize,
    downloadUrl: `/api/v1/hr/sops/${row.id}/file`,
    uploadedByUserId: row.uploadedByUserId,
    uploadedByName,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

const sopInclude = {
  uploadedBy: {
    select: {
      email: true,
      employee: { select: { firstName: true, lastName: true } },
    },
  },
} as const;

export async function listCompanySops(tenantId: string): Promise<CompanySopRecord[]> {
  await ensureCompanySopsSchema();

  const rows = await prisma.companySop.findMany({
    where: { tenantId, isActive: true },
    include: sopInclude,
    orderBy: [{ createdAt: "desc" }],
  });

  return rows.map(serializeSop);
}

export async function getCompanySop(tenantId: string, sopId: string) {
  await ensureCompanySopsSchema();

  const row = await prisma.companySop.findFirst({
    where: { id: sopId, tenantId, isActive: true },
  });

  if (!row) {
    throw new ApiError(404, "SOP not found.");
  }

  return row;
}

export async function createCompanySop(input: {
  tenantId: string;
  uploadedByUserId: string;
  title: string;
  description?: string;
  fileName: string;
  contentBase64: string;
}): Promise<CompanySopRecord> {
  await ensureCompanySopsSchema();

  const parsed = parseEmployeeDocumentDataUrl(input.contentBase64);
  if (parsed.mime !== "application/pdf") {
    throw new ApiError(400, "SOPs must be PDF files.");
  }

  const saved = await saveEmployeeDocumentFile(
    input.tenantId,
    SOP_STORAGE_EMPLOYEE_ID,
    input.contentBase64,
    input.fileName
  );

  const row = await prisma.companySop.create({
    data: withTenant(input.tenantId, {
      uploadedByUserId: input.uploadedByUserId,
      title: input.title.trim(),
      description: input.description?.trim() || null,
      fileName: saved.fileName,
      mimeType: saved.mimeType,
      fileSize: saved.fileSize,
      storagePath: saved.storagePath,
      isActive: true,
    }),
    include: sopInclude,
  });

  return serializeSop(row);
}

export async function deleteCompanySop(
  tenantId: string,
  sopId: string
): Promise<void> {
  await ensureCompanySopsSchema();

  const row = await prisma.companySop.findFirst({
    where: { id: sopId, tenantId, isActive: true },
  });

  if (!row) {
    throw new ApiError(404, "SOP not found.");
  }

  await prisma.companySop.update({
    where: { id: sopId },
    data: { isActive: false },
  });

  try {
    await deleteEmployeeDocumentFile(row.storagePath);
  } catch (error) {
    console.error("[company-sop] failed to delete file", error);
  }
}
