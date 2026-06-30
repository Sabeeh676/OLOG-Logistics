import type { PayrollExportFormat } from "@/lib/payroll/types";
import { PAYROLL_EXPORT_FORMATS } from "@/lib/payroll/types";
import { prisma } from "@/lib/prisma";
import { getTenantSettings } from "@/lib/tenant-settings/service";

export type PayrollExportLogRecord = {
  id: string;
  periodStart: string;
  periodEnd: string;
  format: PayrollExportFormat;
  rowCount: number;
  filename: string;
  exportedByEmail: string | null;
  createdAt: string;
};

export async function getTenantDefaultPayrollFormat(
  tenantId: string
): Promise<PayrollExportFormat> {
  const settings = await getTenantSettings(tenantId);
  const format = settings.defaultPayrollFormat as PayrollExportFormat;
  return PAYROLL_EXPORT_FORMATS.includes(format) ? format : "STANDARD";
}

export async function listPayrollExportLogs(
  tenantId: string,
  limit = 20
): Promise<PayrollExportLogRecord[]> {
  const rows = await prisma.payrollExportLog.findMany({
    where: { tenantId },
    include: {
      exportedBy: { select: { email: true } },
    },
    orderBy: { createdAt: "desc" },
    take: limit,
  });

  return rows.map((row) => ({
    id: row.id,
    periodStart: row.periodStart.toISOString().slice(0, 10),
    periodEnd: row.periodEnd.toISOString().slice(0, 10),
    format: row.format as PayrollExportFormat,
    rowCount: row.rowCount,
    filename: row.filename,
    exportedByEmail: row.exportedBy?.email ?? null,
    createdAt: row.createdAt.toISOString(),
  }));
}

export async function recordPayrollExportLog(input: {
  tenantId: string;
  exportedById: string | null;
  periodStart: string;
  periodEnd: string;
  format: PayrollExportFormat;
  rowCount: number;
  filename: string;
}) {
  await prisma.payrollExportLog.create({
    data: {
      tenantId: input.tenantId,
      exportedById: input.exportedById,
      periodStart: new Date(`${input.periodStart}T00:00:00.000Z`),
      periodEnd: new Date(`${input.periodEnd}T00:00:00.000Z`),
      format: input.format,
      rowCount: input.rowCount,
      filename: input.filename,
    },
  });
}
