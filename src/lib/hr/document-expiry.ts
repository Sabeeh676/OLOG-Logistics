import { isValidTenantId } from "@/lib/audit/request-meta";
import { formatFullName } from "@/lib/employees/types";
import { formatAppDate } from "@/lib/format/date";
import { prisma, withPrismaRetry } from "@/lib/prisma";
import type {
  DocumentExpiryBucket,
  DocumentExpiryReportResult,
  ExpiringDocumentRow,
} from "@/lib/reports/types";
import { DOCUMENT_EXPIRY_BUCKET_LABELS } from "@/lib/reports/types";

export type { DocumentExpiryBucket, DocumentExpiryReportResult, ExpiringDocumentRow };
export { DOCUMENT_EXPIRY_BUCKET_LABELS };

function classifyExpiry(
  expiresAt: Date,
  now: Date
): { bucket: DocumentExpiryBucket; daysUntilExpiration: number } | null {
  const msPerDay = 86_400_000;
  const daysUntilExpiration = Math.ceil(
    (expiresAt.getTime() - now.getTime()) / msPerDay
  );

  if (daysUntilExpiration < 0) {
    return { bucket: "EXPIRED", daysUntilExpiration };
  }
  if (daysUntilExpiration <= 30) {
    return { bucket: "WITHIN_30_DAYS", daysUntilExpiration };
  }
  if (daysUntilExpiration <= 60) {
    return { bucket: "WITHIN_60_DAYS", daysUntilExpiration };
  }
  if (daysUntilExpiration <= 90) {
    return { bucket: "WITHIN_90_DAYS", daysUntilExpiration };
  }

  return null;
}

export async function countActionableDocumentExpiryAlerts(
  tenantId: string
): Promise<number> {
  const report = await getDocumentExpiryReport(tenantId);
  return (
    report.summary.EXPIRED +
    report.summary.WITHIN_30_DAYS +
    report.summary.WITHIN_60_DAYS +
    report.summary.WITHIN_90_DAYS
  );
}

export async function getDocumentExpiryReport(
  tenantId: string
): Promise<DocumentExpiryReportResult> {
  const summary: Record<DocumentExpiryBucket, number> = {
    EXPIRED: 0,
    WITHIN_30_DAYS: 0,
    WITHIN_60_DAYS: 0,
    WITHIN_90_DAYS: 0,
  };

  if (!isValidTenantId(tenantId)) {
    return { summary, rows: [] };
  }

  const now = new Date();
  const horizon = new Date(now);
  horizon.setDate(horizon.getDate() + 90);

  const documents = await withPrismaRetry(() =>
    prisma.employeeDocument.findMany({
      where: {
        tenantId,
        reviewStatus: "APPROVED",
        expiresAt: { not: null, lte: horizon },
      },
      include: {
        employee: {
          select: { firstName: true, lastName: true, employeeCode: true },
        },
      },
      orderBy: { expiresAt: "asc" },
    })
  );

  const rows: ExpiringDocumentRow[] = [];

  for (const document of documents) {
    if (!document.expiresAt) continue;
    const classified = classifyExpiry(document.expiresAt, now);
    if (!classified) continue;

    summary[classified.bucket] += 1;
    rows.push({
      id: document.id,
      employeeId: document.employeeId,
      employeeName: formatFullName(
        document.employee.firstName,
        document.employee.lastName
      ),
      employeeCode: document.employee.employeeCode,
      title: document.title,
      category: document.category,
      expiresAt: document.expiresAt.toISOString(),
      bucket: classified.bucket,
      daysUntilExpiration: classified.daysUntilExpiration,
    });
  }

  return { summary, rows };
}

export function formatDocumentExpiryLabel(expiresAt: string): string {
  return formatAppDate(expiresAt);
}
