import { formatAppDate } from "@/lib/format/date";
import { formatFullName } from "@/lib/employees/types";
import { isValidTenantId } from "@/lib/audit/request-meta";
import {
  LICENSE_BUCKET_LABELS,
  type LicenseComplianceBucket,
} from "@/lib/reports/types";
import { prisma } from "@/lib/prisma";

export type { LicenseComplianceBucket } from "@/lib/reports/types";
export { LICENSE_BUCKET_LABELS } from "@/lib/reports/types";

export type LicenseComplianceRow = {
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  driverLicense: string;
  licenseExpiration: string;
  expirationLabel: string;
  bucket: LicenseComplianceBucket;
  bucketLabel: string;
  daysUntilExpiration: number;
};

export type LicenseComplianceReportResult = {
  generatedAt: string;
  rows: LicenseComplianceRow[];
  summary: Record<LicenseComplianceBucket, number>;
};

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function classifyExpiration(
  expiration: Date,
  now: Date
): { bucket: LicenseComplianceBucket; daysUntil: number } {
  const expDay = new Date(expiration);
  expDay.setHours(0, 0, 0, 0);
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);

  const daysUntil = Math.ceil(
    (expDay.getTime() - today.getTime()) / (24 * 60 * 60 * 1000)
  );

  if (daysUntil < 0) {
    return { bucket: "EXPIRED", daysUntil };
  }
  if (daysUntil <= 30) {
    return { bucket: "WITHIN_30_DAYS", daysUntil };
  }
  if (daysUntil <= 60) {
    return { bucket: "WITHIN_60_DAYS", daysUntil };
  }
  if (daysUntil <= 90) {
    return { bucket: "WITHIN_90_DAYS", daysUntil };
  }
  return { bucket: "VALID", daysUntil };
}

export async function getLicenseComplianceReport(
  tenantId: string
): Promise<LicenseComplianceReportResult> {
  const emptySummary: Record<LicenseComplianceBucket, number> = {
    EXPIRED: 0,
    WITHIN_30_DAYS: 0,
    WITHIN_60_DAYS: 0,
    WITHIN_90_DAYS: 0,
    VALID: 0,
  };

  if (!isValidTenantId(tenantId)) {
    return {
      generatedAt: new Date().toISOString(),
      rows: [],
      summary: emptySummary,
    };
  }

  const now = new Date();
  const horizon = addDays(now, 90);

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
      employeeCode: true,
      driverLicense: true,
      licenseExpiration: true,
    },
    orderBy: [{ licenseExpiration: "asc" }, { lastName: "asc" }],
  });

  const rows: LicenseComplianceRow[] = [];
  const summary = { ...emptySummary };

  for (const employee of employees) {
    if (!employee.licenseExpiration || !employee.driverLicense) continue;

    const { bucket, daysUntil } = classifyExpiration(employee.licenseExpiration, now);
    summary[bucket] += 1;

    rows.push({
      employeeId: employee.id,
      employeeName: formatFullName(employee.firstName, employee.lastName),
      employeeCode: employee.employeeCode,
      driverLicense: employee.driverLicense,
      licenseExpiration: employee.licenseExpiration.toISOString().slice(0, 10),
      expirationLabel: formatAppDate(employee.licenseExpiration),
      bucket,
      bucketLabel: LICENSE_BUCKET_LABELS[bucket],
      daysUntilExpiration: daysUntil,
    });
  }

  return {
    generatedAt: now.toISOString(),
    rows,
    summary,
  };
}

export function licenseComplianceReportToCsv(
  report: LicenseComplianceReportResult
): string {
  const header =
    "Employee Code,Employee Name,License Number,Expiration Date,Status,Days Until Expiration";
  const lines = report.rows.map((row) =>
    [
      row.employeeCode,
      `"${row.employeeName.replace(/"/g, '""')}"`,
      row.driverLicense,
      row.licenseExpiration,
      row.bucketLabel,
      row.daysUntilExpiration,
    ].join(",")
  );
  return [header, ...lines].join("\n");
}
