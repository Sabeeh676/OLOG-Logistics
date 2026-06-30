import type { Prisma } from "@/generated/prisma/client";
import { ApiError } from "@/lib/api/errors";
import { formatFullName } from "@/lib/employees/types";
import { prisma, withPrismaRetry } from "@/lib/prisma";
import { deleteEmployeeDocumentFile } from "@/lib/storage/index";
import { reconcileEmployeeDocumentReviews, listHrReviewQueue } from "@/lib/hr/reconcile-document-reviews";
import { withTenant } from "@/lib/tenant/context";
import type {
  DocumentReviewStatus,
  EmployeeDocumentCategory,
} from "@/generated/prisma/client";

export type EmployeeDocumentRecord = {
  id: string;
  tenantId: string;
  employeeId: string;
  uploadedByUserId: string;
  title: string;
  category: EmployeeDocumentCategory;
  fileName: string;
  mimeType: string;
  fileSize: number;
  downloadUrl: string;
  notes: string | null;
  expiresAt: string | null;
  reviewStatus: DocumentReviewStatus;
  reviewedAt: string | null;
  rejectionNote: string | null;
  createdAt: string;
  updatedAt: string;
  employeeName?: string;
  employeeCode?: string;
};

export type PendingDocumentReviewRecord = EmployeeDocumentRecord & {
  employeeName: string;
  employeeCode: string;
};

function serializeDocument(row: {
  id: string;
  tenantId: string;
  employeeId: string;
  uploadedByUserId: string;
  title: string;
  category: EmployeeDocumentCategory;
  fileName: string;
  mimeType: string;
  fileSize: number;
  storagePath: string;
  notes: string | null;
  expiresAt: Date | null;
  reviewStatus: DocumentReviewStatus;
  reviewedAt: Date | null;
  rejectionNote: string | null;
  createdAt: Date;
  updatedAt: Date;
  employee?: { firstName: string; lastName: string; employeeCode: string };
}): EmployeeDocumentRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    employeeId: row.employeeId,
    uploadedByUserId: row.uploadedByUserId,
    title: row.title,
    category: row.category,
    fileName: row.fileName,
    mimeType: row.mimeType,
    fileSize: row.fileSize,
    downloadUrl: `/api/v1/hr/documents/${row.id}/file`,
    notes: row.notes,
    expiresAt: row.expiresAt?.toISOString() ?? null,
    reviewStatus: row.reviewStatus,
    reviewedAt: row.reviewedAt?.toISOString() ?? null,
    rejectionNote: row.rejectionNote,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    ...(row.employee
      ? {
          employeeName: formatFullName(row.employee.firstName, row.employee.lastName),
          employeeCode: row.employee.employeeCode,
        }
      : {}),
  };
}

export async function listEmployeeDocuments(
  tenantId: string,
  employeeId: string
): Promise<EmployeeDocumentRecord[]> {
  const rows = await prisma.employeeDocument.findMany({
    where: { tenantId, employeeId },
    orderBy: [{ createdAt: "desc" }],
  });

  return rows.map(serializeDocument);
}

export async function listPendingDocumentReviews(
  tenantId: string
): Promise<PendingDocumentReviewRecord[]> {
  const queue = await listHrReviewQueue(tenantId);
  return queue
    .filter((item) => item.canApprove && item.documentId)
    .map((item) => ({
      id: item.documentId!,
      tenantId,
      employeeId: item.employeeId,
      uploadedByUserId: "",
      title: item.title,
      category: "OTHER" as const,
      fileName: item.title,
      mimeType: "application/octet-stream",
      fileSize: 0,
      downloadUrl: item.downloadUrl!,
      notes: null,
      expiresAt: null,
      reviewStatus: "PENDING" as const,
      reviewedAt: null,
      rejectionNote: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      employeeName: item.employeeName,
      employeeCode: item.employeeCode,
    }));
}

export async function getEmployeeDocument(
  tenantId: string,
  documentId: string
): Promise<EmployeeDocumentRecord & { storagePath: string }> {
  const row = await prisma.employeeDocument.findFirst({
    where: { id: documentId, tenantId },
  });

  if (!row) {
    throw new ApiError(404, "Document not found.");
  }

  return { ...serializeDocument(row), storagePath: row.storagePath };
}

async function applyOnboardingItemAfterUpload(
  tx: Prisma.TransactionClient,
  item: {
    id: string;
    signatureName: string | null;
    requirement: { requiresSignature: boolean };
  },
  documentId: string,
  reviewStatus: DocumentReviewStatus
) {
  const approved = reviewStatus === "APPROVED";
  const needsSignature = item.requirement.requiresSignature;

  await tx.employeeOnboardingItem.update({
    where: { id: item.id },
    data: {
      documentId,
      status: approved
        ? needsSignature
          ? item.signatureName
            ? "COMPLETED"
            : "SUBMITTED"
          : "COMPLETED"
        : "SUBMITTED",
      completedAt:
        approved && (!needsSignature || item.signatureName) ? new Date() : null,
    },
  });
}

export async function createEmployeeDocument(
  tenantId: string,
  employeeId: string,
  uploadedByUserId: string,
  input: {
    title: string;
    category: EmployeeDocumentCategory;
    fileName: string;
    mimeType: string;
    fileSize: number;
    storagePath: string;
    notes?: string;
    expiresAt?: string;
    onboardingItemId?: string;
    uploadedByManager?: boolean;
  }
): Promise<EmployeeDocumentRecord> {
  const employee = await prisma.employee.findFirst({
    where: { id: employeeId, tenantId },
    select: { id: true },
  });

  if (!employee) {
    throw new ApiError(404, "Employee not found.");
  }

  const reviewStatus: DocumentReviewStatus = input.uploadedByManager
    ? "APPROVED"
    : "PENDING";

  const created = await prisma.$transaction(async (tx) => {
    const document = await tx.employeeDocument.create({
      data: withTenant(tenantId, {
        employeeId,
        uploadedByUserId,
        title: input.title,
        category: input.category,
        fileName: input.fileName,
        mimeType: input.mimeType,
        fileSize: input.fileSize,
        storagePath: input.storagePath,
        notes: input.notes,
        expiresAt: input.expiresAt ? new Date(input.expiresAt) : undefined,
        reviewStatus,
        reviewedAt: reviewStatus === "APPROVED" ? new Date() : undefined,
        reviewedByUserId:
          reviewStatus === "APPROVED" ? uploadedByUserId : undefined,
      }),
    });

    if (input.onboardingItemId) {
      const item = await tx.employeeOnboardingItem.findFirst({
        where: {
          id: input.onboardingItemId,
          tenantId,
          employeeId,
        },
        include: { requirement: true },
      });

      if (!item) {
        throw new ApiError(404, "Onboarding item not found.");
      }

      if (item.requirement.requiresUpload) {
        await applyOnboardingItemAfterUpload(tx, item, document.id, reviewStatus);
      }
    }

    return document;
  });

  const { refreshEmployeeOnboardingStatus } = await import(
    "@/lib/hr/onboarding"
  );
  await refreshEmployeeOnboardingStatus(tenantId, employeeId);

  return serializeDocument(created);
}

export async function approveEmployeeDocument(
  tenantId: string,
  documentId: string,
  reviewerUserId: string
): Promise<EmployeeDocumentRecord> {
  const existing = await prisma.employeeDocument.findFirst({
    where: { id: documentId, tenantId },
    include: {
      onboardingItems: {
        include: { requirement: true },
      },
    },
  });

  if (!existing) {
    throw new ApiError(404, "Document not found.");
  }

  if (existing.reviewStatus !== "PENDING") {
    throw new ApiError(400, "Only pending documents can be approved.");
  }

  const updated = await prisma.$transaction(async (tx) => {
    const document = await tx.employeeDocument.update({
      where: { id: documentId },
      data: {
        reviewStatus: "APPROVED",
        reviewedByUserId: reviewerUserId,
        reviewedAt: new Date(),
        rejectionNote: null,
      },
    });

    for (const item of existing.onboardingItems) {
      if (item.requirement.requiresUpload) {
        await applyOnboardingItemAfterUpload(tx, item, document.id, "APPROVED");
      }
    }

    return document;
  });

  const { refreshEmployeeOnboardingStatus } = await import(
    "@/lib/hr/onboarding"
  );
  await refreshEmployeeOnboardingStatus(tenantId, existing.employeeId);

  return serializeDocument(updated);
}

export async function rejectEmployeeDocument(
  tenantId: string,
  documentId: string,
  reviewerUserId: string,
  rejectionNote: string
): Promise<EmployeeDocumentRecord> {
  const existing = await prisma.employeeDocument.findFirst({
    where: { id: documentId, tenantId },
    include: { onboardingItems: true },
  });

  if (!existing) {
    throw new ApiError(404, "Document not found.");
  }

  if (existing.reviewStatus !== "PENDING") {
    throw new ApiError(400, "Only pending documents can be rejected.");
  }

  const updated = await prisma.$transaction(async (tx) => {
    const document = await tx.employeeDocument.update({
      where: { id: documentId },
      data: {
        reviewStatus: "REJECTED",
        reviewedByUserId: reviewerUserId,
        reviewedAt: new Date(),
        rejectionNote,
      },
    });

    for (const item of existing.onboardingItems) {
      await tx.employeeOnboardingItem.update({
        where: { id: item.id },
        data: {
          status: "PENDING",
          documentId: null,
          completedAt: null,
        },
      });
    }

    return document;
  });

  const { refreshEmployeeOnboardingStatus } = await import(
    "@/lib/hr/onboarding"
  );
  await refreshEmployeeOnboardingStatus(tenantId, existing.employeeId);

  return serializeDocument(updated);
}

export async function deleteEmployeeDocument(
  tenantId: string,
  documentId: string,
  employeeId?: string
): Promise<void> {
  const existing = await prisma.employeeDocument.findFirst({
    where: {
      id: documentId,
      tenantId,
      ...(employeeId ? { employeeId } : {}),
    },
  });

  if (!existing) {
    throw new ApiError(404, "Document not found.");
  }

  await withPrismaRetry(async () => {
    await prisma.employeeDocument.delete({ where: { id: documentId } });
  });

  try {
    await deleteEmployeeDocumentFile(existing.storagePath);
  } catch {
    // File may already be missing on disk.
  }
}
