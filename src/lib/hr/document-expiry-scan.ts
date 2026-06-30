import { isValidTenantId } from "@/lib/audit/request-meta";
import { formatFullName } from "@/lib/employees/types";
import { formatAppDate } from "@/lib/format/date";
import type { DocumentExpiryBucket } from "@/lib/reports/types";
import { DOCUMENT_EXPIRY_BUCKET_LABELS } from "@/lib/reports/types";
import { notifyDocumentExpiring } from "@/lib/notifications/workforce";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

export type DocumentExpiryScanRow = {
  documentId: string;
  employeeId: string;
  employeeName: string;
  employeeEmail: string;
  title: string;
  category: string;
  expiresAt: string;
  bucket: DocumentExpiryBucket;
  bucketLabel: string;
  daysUntilExpiration: number;
  notificationSent: boolean;
};

export type DocumentExpiryScanResult = {
  tenantId: string;
  scannedAt: string;
  documentsScanned: number;
  alertsTriggered: number;
  rows: DocumentExpiryScanRow[];
};

type DocumentExpiryAlertTracking = {
  expiresAt: string;
  sentWindows: Partial<Record<DocumentExpiryBucket, string>>;
};

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function classifyDaysUntil(expiration: Date, now: Date): number {
  const expDay = new Date(expiration);
  expDay.setHours(0, 0, 0, 0);
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  return Math.ceil((expDay.getTime() - today.getTime()) / (24 * 60 * 60 * 1000));
}

export function resolveDocumentExpiryAlertWindow(
  daysUntil: number
): DocumentExpiryBucket | null {
  if (daysUntil < 0) return "EXPIRED";
  if (daysUntil <= 30) return "WITHIN_30_DAYS";
  if (daysUntil <= 60) return "WITHIN_60_DAYS";
  if (daysUntil <= 90) return "WITHIN_90_DAYS";
  return null;
}

function parseAlertTracking(
  raw: unknown,
  expiresAtKey: string
): DocumentExpiryAlertTracking {
  if (!raw || typeof raw !== "object") {
    return { expiresAt: expiresAtKey, sentWindows: {} };
  }

  const record = raw as Record<string, unknown>;
  const documentExpiry = record.documentExpiry;

  if (!documentExpiry || typeof documentExpiry !== "object") {
    return { expiresAt: expiresAtKey, sentWindows: {} };
  }

  const tracking = documentExpiry as Record<string, unknown>;
  const trackedExpiresAt =
    typeof tracking.expiresAt === "string" ? tracking.expiresAt : expiresAtKey;

  if (trackedExpiresAt !== expiresAtKey) {
    return { expiresAt: expiresAtKey, sentWindows: {} };
  }

  const sentWindows =
    tracking.sentWindows && typeof tracking.sentWindows === "object"
      ? (tracking.sentWindows as Partial<Record<DocumentExpiryBucket, string>>)
      : {};

  return { expiresAt: expiresAtKey, sentWindows };
}

function buildAlertTracking(
  existing: unknown,
  expiresAtKey: string,
  bucket: DocumentExpiryBucket
): Prisma.InputJsonValue {
  const tracking = parseAlertTracking(existing, expiresAtKey);
  const sentOn = todayKey();

  const base =
    existing && typeof existing === "object"
      ? { ...(existing as Record<string, unknown>) }
      : {};

  return {
    ...base,
    documentExpiry: {
      expiresAt: expiresAtKey,
      sentWindows: {
        ...tracking.sentWindows,
        [bucket]: sentOn,
      },
    },
  };
}

function shouldSendWindowAlert(
  tracking: DocumentExpiryAlertTracking,
  bucket: DocumentExpiryBucket
): boolean {
  return !tracking.sentWindows[bucket];
}

export async function scanTenantDocumentExpiry(
  tenantId: string
): Promise<DocumentExpiryScanResult> {
  const now = new Date();
  const horizon = new Date(now);
  horizon.setDate(horizon.getDate() + 90);

  if (!isValidTenantId(tenantId)) {
    return {
      tenantId,
      scannedAt: now.toISOString(),
      documentsScanned: 0,
      alertsTriggered: 0,
      rows: [],
    };
  }

  const documents = await prisma.employeeDocument.findMany({
    where: {
      tenantId,
      reviewStatus: "APPROVED",
      expiresAt: { not: null, lte: horizon },
    },
    include: {
      employee: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
        },
      },
    },
    orderBy: { expiresAt: "asc" },
  });

  const rows: DocumentExpiryScanRow[] = [];
  let alertsTriggered = 0;

  for (const document of documents) {
    if (!document.expiresAt) continue;

    const expiresAtKey = document.expiresAt.toISOString().slice(0, 10);
    const daysUntil = classifyDaysUntil(document.expiresAt, now);
    const bucket = resolveDocumentExpiryAlertWindow(daysUntil);
    if (!bucket) continue;

    const tracking = parseAlertTracking(document.expiryAlerts, expiresAtKey);
    const shouldNotify = shouldSendWindowAlert(tracking, bucket);
    const employeeName = formatFullName(
      document.employee.firstName,
      document.employee.lastName
    );

    rows.push({
      documentId: document.id,
      employeeId: document.employeeId,
      employeeName,
      employeeEmail: document.employee.email,
      title: document.title,
      category: document.category,
      expiresAt: expiresAtKey,
      bucket,
      bucketLabel: DOCUMENT_EXPIRY_BUCKET_LABELS[bucket],
      daysUntilExpiration: daysUntil,
      notificationSent: shouldNotify,
    });

    if (!shouldNotify) continue;

    await notifyDocumentExpiring({
      tenantId,
      documentId: document.id,
      employeeId: document.employeeId,
      employeeName,
      employeeEmail: document.employee.email,
      documentTitle: document.title,
      documentCategory: document.category,
      expiresAt: expiresAtKey,
      expirationLabel: formatAppDate(document.expiresAt),
      bucket,
      daysUntilExpiration: daysUntil,
    });

    await prisma.employeeDocument.update({
      where: { id: document.id },
      data: {
        expiryAlerts: buildAlertTracking(document.expiryAlerts, expiresAtKey, bucket),
      },
    });

    alertsTriggered += 1;
  }

  return {
    tenantId,
    scannedAt: now.toISOString(),
    documentsScanned: documents.length,
    alertsTriggered,
    rows,
  };
}

export async function scanAllTenantsDocumentExpiry(): Promise<{
  scannedAt: string;
  tenantsScanned: number;
  totalAlertsTriggered: number;
  results: DocumentExpiryScanResult[];
}> {
  const tenants = await prisma.tenant.findMany({
    where: { isActive: true },
    select: { id: true },
  });

  const results: DocumentExpiryScanResult[] = [];
  let totalAlertsTriggered = 0;

  for (const tenant of tenants) {
    const result = await scanTenantDocumentExpiry(tenant.id);
    results.push(result);
    totalAlertsTriggered += result.alertsTriggered;
  }

  return {
    scannedAt: new Date().toISOString(),
    tenantsScanned: tenants.length,
    totalAlertsTriggered,
    results,
  };
}
