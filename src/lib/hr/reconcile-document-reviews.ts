import { prisma } from "@/lib/prisma";

export type HrReviewQueueItem = {
  kind: "document" | "onboarding_item";
  id: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  title: string;
  subtitle: string;
  documentId: string | null;
  downloadUrl: string | null;
  onboardingItemId: string | null;
  canApprove: boolean;
};

/**
 * Documents uploaded before the HR review workflow was added were backfilled as
 * APPROVED when `review_status` was introduced. Self-service employee uploads
 * that were never formally reviewed should appear in the pending queue.
 *
 * Onboarding steps marked COMPLETED without a stored file are reset to PENDING
 * so employees can re-upload and HR can review.
 */
export async function reconcileEmployeeDocumentReviews(
  tenantId: string
): Promise<number> {
  let updated = 0;

  const candidates = await prisma.employeeDocument.findMany({
    where: {
      tenantId,
      reviewedAt: null,
      reviewStatus: { in: ["APPROVED", "PENDING"] },
    },
    include: {
      employee: { select: { id: true, userId: true } },
      onboardingItems: {
        include: { requirement: true },
      },
    },
  });

  const touchedEmployeeIds = new Set<string>();

  for (const document of candidates) {
    const employeeUserId = document.employee.userId;
    const isSelfUpload =
      employeeUserId != null && document.uploadedByUserId === employeeUserId;

    if (!isSelfUpload) continue;

    const needsPending =
      document.reviewStatus !== "PENDING" ||
      document.onboardingItems.some(
        (item) =>
          item.status === "COMPLETED" &&
          item.requirement.requiresUpload &&
          !item.requirement.requiresSignature
      );

    if (!needsPending) continue;

    await prisma.$transaction(async (tx) => {
      if (document.reviewStatus !== "PENDING") {
        await tx.employeeDocument.update({
          where: { id: document.id },
          data: { reviewStatus: "PENDING" },
        });
      }

      for (const item of document.onboardingItems) {
        if (
          item.status === "COMPLETED" &&
          item.requirement.requiresUpload &&
          !item.requirement.requiresSignature
        ) {
          await tx.employeeOnboardingItem.update({
            where: { id: item.id },
            data: {
              status: "SUBMITTED",
              completedAt: null,
            },
          });
        }
      }
    });

    touchedEmployeeIds.add(document.employee.id);
    updated += 1;
  }

  const orphanedItems = await prisma.employeeOnboardingItem.findMany({
    where: {
      tenantId,
      status: "COMPLETED",
      documentId: null,
      requirement: { requiresUpload: true, isActive: true },
    },
    select: { id: true, employeeId: true },
  });

  if (orphanedItems.length > 0) {
    await prisma.employeeOnboardingItem.updateMany({
      where: {
        id: { in: orphanedItems.map((item) => item.id) },
      },
      data: {
        status: "PENDING",
        completedAt: null,
      },
    });

    for (const item of orphanedItems) {
      touchedEmployeeIds.add(item.employeeId);
    }
    updated += orphanedItems.length;
  }

  if (touchedEmployeeIds.size > 0) {
    const { refreshEmployeeOnboardingStatus } = await import(
      "@/lib/hr/onboarding"
    );
    await Promise.all(
      [...touchedEmployeeIds].map((employeeId) =>
        refreshEmployeeOnboardingStatus(tenantId, employeeId)
      )
    );
  }

  return updated;
}

export async function listHrReviewQueue(
  tenantId: string
): Promise<HrReviewQueueItem[]> {
  await reconcileEmployeeDocumentReviews(tenantId);

  const [pendingDocuments, pendingItems] = await Promise.all([
    prisma.employeeDocument.findMany({
      where: { tenantId, reviewStatus: "PENDING" },
      include: {
        employee: {
          select: { id: true, firstName: true, lastName: true, employeeCode: true },
        },
        onboardingItems: { select: { id: true } },
      },
      orderBy: [{ createdAt: "asc" }],
    }),
    prisma.employeeOnboardingItem.findMany({
      where: {
        tenantId,
        status: { in: ["PENDING", "SUBMITTED"] },
        requirement: { requiresUpload: true, isActive: true, isRequired: true },
        OR: [{ documentId: null }, { document: { reviewStatus: "PENDING" } }],
      },
      include: {
        employee: {
          select: { id: true, firstName: true, lastName: true, employeeCode: true },
        },
        requirement: { select: { title: true } },
        document: { select: { id: true, title: true, reviewStatus: true } },
      },
      orderBy: [{ updatedAt: "asc" }],
    }),
  ]);

  const queue: HrReviewQueueItem[] = [];
  const seenDocumentIds = new Set<string>();

  for (const document of pendingDocuments) {
    seenDocumentIds.add(document.id);
    queue.push({
      kind: "document",
      id: document.id,
      employeeId: document.employee.id,
      employeeName: `${document.employee.firstName} ${document.employee.lastName}`,
      employeeCode: document.employee.employeeCode,
      title: document.title,
      subtitle: "Uploaded file awaiting HR approval",
      documentId: document.id,
      downloadUrl: `/api/v1/hr/documents/${document.id}/file`,
      onboardingItemId: document.onboardingItems[0]?.id ?? null,
      canApprove: true,
    });
  }

  for (const item of pendingItems) {
    if (item.documentId && seenDocumentIds.has(item.documentId)) {
      continue;
    }

    queue.push({
      kind: item.documentId ? "document" : "onboarding_item",
      id: item.documentId ?? item.id,
      employeeId: item.employee.id,
      employeeName: `${item.employee.firstName} ${item.employee.lastName}`,
      employeeCode: item.employee.employeeCode,
      title: item.requirement.title,
      subtitle: item.documentId
        ? `${item.document?.title ?? "Document"} awaiting HR approval`
        : "Marked complete without a file — employee must re-upload",
      documentId: item.documentId,
      downloadUrl: item.documentId
        ? `/api/v1/hr/documents/${item.documentId}/file`
        : null,
      onboardingItemId: item.id,
      canApprove: Boolean(item.documentId && item.document?.reviewStatus === "PENDING"),
    });
  }

  return queue.sort((a, b) => a.employeeName.localeCompare(b.employeeName));
}
