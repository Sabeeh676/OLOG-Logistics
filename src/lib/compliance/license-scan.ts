import { isValidTenantId } from "@/lib/audit/request-meta";
import { formatFullName } from "@/lib/employees/types";
import { formatAppDate } from "@/lib/format/date";
import {
  notifyLicenseExpiring,
} from "@/lib/notifications/workforce";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import type { LicenseAlertTracking, LicenseAlertWindow } from "@/lib/compliance/types";
import { LICENSE_ALERT_WINDOW_LABELS } from "@/lib/compliance/types";

export type LicenseScanRow = {
  employeeId: string;
  employeeName: string;
  employeeEmail: string;
  licenseExpiration: string;
  window: LicenseAlertWindow;
  windowLabel: string;
  daysUntilExpiration: number;
  notificationSent: boolean;
};

export type LicenseScanResult = {
  tenantId: string;
  scannedAt: string;
  employeesScanned: number;
  alertsTriggered: number;
  rows: LicenseScanRow[];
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

export function resolveLicenseAlertWindow(
  daysUntil: number
): LicenseAlertWindow | null {
  if (daysUntil < 0) return "EXPIRED";
  if (daysUntil <= 7) return "WITHIN_7_DAYS";
  if (daysUntil <= 30) return "WITHIN_30_DAYS";
  if (daysUntil <= 60) return "WITHIN_60_DAYS";
  if (daysUntil <= 90) return "WITHIN_90_DAYS";
  return null;
}

function parseAlertTracking(
  raw: unknown,
  expirationKey: string
): LicenseAlertTracking {
  if (!raw || typeof raw !== "object") {
    return { expirationDate: expirationKey, sentWindows: {} };
  }

  const record = raw as Record<string, unknown>;
  const license = record.license;

  if (!license || typeof license !== "object") {
    return { expirationDate: expirationKey, sentWindows: {} };
  }

  const licenseRecord = license as Record<string, unknown>;
  const trackedExpiration =
    typeof licenseRecord.expirationDate === "string"
      ? licenseRecord.expirationDate
      : expirationKey;

  if (trackedExpiration !== expirationKey) {
    return { expirationDate: expirationKey, sentWindows: {} };
  }

  const sentWindows =
    licenseRecord.sentWindows && typeof licenseRecord.sentWindows === "object"
      ? (licenseRecord.sentWindows as Partial<Record<LicenseAlertWindow, string>>)
      : {};

  return { expirationDate: expirationKey, sentWindows };
}

function buildAlertTracking(
  existing: unknown,
  expirationKey: string,
  window: LicenseAlertWindow
): Prisma.InputJsonValue {
  const tracking = parseAlertTracking(existing, expirationKey);
  const sentOn = todayKey();

  const base =
    existing && typeof existing === "object"
      ? { ...(existing as Record<string, unknown>) }
      : {};

  return {
    ...base,
    license: {
      expirationDate: expirationKey,
      sentWindows: {
        ...tracking.sentWindows,
        [window]: sentOn,
      },
    },
  };
}

function shouldSendWindowAlert(
  tracking: LicenseAlertTracking,
  window: LicenseAlertWindow
): boolean {
  return !tracking.sentWindows[window];
}

export async function scanTenantLicenseCompliance(
  tenantId: string
): Promise<LicenseScanResult> {
  const now = new Date();
  const horizon = new Date(now);
  horizon.setDate(horizon.getDate() + 90);

  if (!isValidTenantId(tenantId)) {
    return {
      tenantId,
      scannedAt: now.toISOString(),
      employeesScanned: 0,
      alertsTriggered: 0,
      rows: [],
    };
  }

  const employees = await prisma.employee.findMany({
    where: {
      tenantId,
      isActive: true,
      driverLicense: { not: null },
      licenseExpiration: { not: null, lte: horizon },
    },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      licenseExpiration: true,
      certificationAlerts: true,
    },
    orderBy: { licenseExpiration: "asc" },
  });

  const rows: LicenseScanRow[] = [];
  let alertsTriggered = 0;

  for (const employee of employees) {
    if (!employee.licenseExpiration) continue;

    const expirationKey = employee.licenseExpiration.toISOString().slice(0, 10);
    const daysUntil = classifyDaysUntil(employee.licenseExpiration, now);
    const window = resolveLicenseAlertWindow(daysUntil);
    if (!window) continue;

    const tracking = parseAlertTracking(employee.certificationAlerts, expirationKey);
    const shouldNotify = shouldSendWindowAlert(tracking, window);
    const employeeName = formatFullName(employee.firstName, employee.lastName);

    rows.push({
      employeeId: employee.id,
      employeeName,
      employeeEmail: employee.email,
      licenseExpiration: expirationKey,
      window,
      windowLabel: LICENSE_ALERT_WINDOW_LABELS[window],
      daysUntilExpiration: daysUntil,
      notificationSent: shouldNotify,
    });

    if (!shouldNotify) continue;

    await notifyLicenseExpiring({
      tenantId,
      employeeId: employee.id,
      employeeName,
      employeeEmail: employee.email,
      licenseExpiration: expirationKey,
      expirationLabel: formatAppDate(employee.licenseExpiration),
      window,
      daysUntilExpiration: daysUntil,
    });

    await prisma.employee.update({
      where: { id: employee.id },
      data: {
        certificationAlerts: buildAlertTracking(
          employee.certificationAlerts,
          expirationKey,
          window
        ),
      },
    });

    alertsTriggered += 1;
  }

  return {
    tenantId,
    scannedAt: now.toISOString(),
    employeesScanned: employees.length,
    alertsTriggered,
    rows,
  };
}

export async function scanAllTenantsLicenseCompliance(): Promise<{
  scannedAt: string;
  tenantsScanned: number;
  totalAlertsTriggered: number;
  results: LicenseScanResult[];
}> {
  const tenants = await prisma.tenant.findMany({
    where: { isActive: true },
    select: { id: true },
  });

  const results: LicenseScanResult[] = [];
  let totalAlertsTriggered = 0;

  for (const tenant of tenants) {
    const result = await scanTenantLicenseCompliance(tenant.id);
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

export async function countActionableLicenseAlerts(
  tenantId: string
): Promise<number> {
  if (!isValidTenantId(tenantId)) return 0;

  const now = new Date();
  const horizon = new Date(now);
  horizon.setDate(horizon.getDate() + 90);

  return prisma.employee.count({
    where: {
      tenantId,
      isActive: true,
      driverLicense: { not: null },
      licenseExpiration: { not: null, lte: horizon },
    },
  });
}
