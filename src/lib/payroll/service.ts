import { ApiError } from "@/lib/api/errors";
import { formatFullName } from "@/lib/employees/types";
import { prisma, withPrismaRetry } from "@/lib/prisma";
import { calculatePayrollAmounts } from "@/lib/payroll/calculate";
import {
  buildPayrollExportFile,
  buildPayrollFilename,
} from "@/lib/payroll/formats";
import type {
  PayrollExportFormat,
  PayrollExportRow,
} from "@/lib/payroll/types";
import { normalizePayrollRange } from "@/lib/timesheets/pay-period";
import { roundHours } from "@/lib/timesheets/types";

export type PayrollPreviewResult = {
  periodStart: string;
  periodEnd: string;
  format: PayrollExportFormat;
  rows: PayrollExportRow[];
  totals: {
    regularHours: number;
    overtimeHours: number;
    doubleTimeHours: number;
    holidayHours: number;
    totalHours: number;
    grossPay: number;
    employeeCount: number;
    missingPayRateCount: number;
  };
};

const payrollTimesheetInclude = {
  employee: {
    select: {
      id: true,
      employeeCode: true,
      firstName: true,
      lastName: true,
      email: true,
      payrollId: true,
      hourlyRate: true,
      overtimeRate: true,
    },
  },
} as const;

function resolvePayrollRange(periodStartInput: string, periodEndInput: string) {
  try {
    return normalizePayrollRange(periodStartInput, periodEndInput);
  } catch (error) {
    throw new ApiError(
      400,
      error instanceof Error ? error.message : "Invalid pay period range."
    );
  }
}

async function fetchApprovedTimesheets(
  tenantId: string,
  periodStart: Date,
  periodEnd: Date
) {
  return prisma.timesheet.findMany({
    where: {
      tenantId,
      status: "APPROVED",
      periodStart: { gte: periodStart },
      periodEnd: { lte: periodEnd },
    },
    include: payrollTimesheetInclude,
    orderBy: [
      { employee: { lastName: "asc" } },
      { employee: { firstName: "asc" } },
      { periodStart: "asc" },
    ],
  });
}

function toExportRow(
  sheet: Awaited<ReturnType<typeof fetchApprovedTimesheets>>[number],
  holidayPayMultiplier: number
): PayrollExportRow {
  const overtimeHours = roundHours(sheet.overtimeHours);
  const doubleTimeHours = roundHours(sheet.doubleTimeHours);
  const holidayHours = roundHours(sheet.holidayHours);
  const pay = calculatePayrollAmounts({
    regularHours: sheet.regularHours,
    overtimeHours,
    doubleTimeHours,
    holidayHours,
    hourlyRate: sheet.employee.hourlyRate,
    overtimeRate: sheet.employee.overtimeRate,
    holidayPayMultiplier,
  });

  return {
    timesheetId: sheet.id,
    employeeId: sheet.employeeId,
    employeeName: formatFullName(
      sheet.employee.firstName,
      sheet.employee.lastName
    ),
    employeeCode: sheet.employee.employeeCode,
    email: sheet.employee.email,
    payrollId: sheet.employee.payrollId,
    periodStart: sheet.periodStart.toISOString().slice(0, 10),
    periodEnd: sheet.periodEnd.toISOString().slice(0, 10),
    regularHours: sheet.regularHours,
    overtimeHours,
    doubleTimeHours,
    holidayHours,
    totalHours: sheet.totalHours,
    pay,
  };
}

function summarizeRows(rows: PayrollExportRow[]): PayrollPreviewResult["totals"] {
  return {
    regularHours: roundHours(rows.reduce((sum, row) => sum + row.regularHours, 0)),
    overtimeHours: roundHours(rows.reduce((sum, row) => sum + row.overtimeHours, 0)),
    doubleTimeHours: roundHours(rows.reduce((sum, row) => sum + row.doubleTimeHours, 0)),
    holidayHours: roundHours(rows.reduce((sum, row) => sum + row.holidayHours, 0)),
    totalHours: roundHours(rows.reduce((sum, row) => sum + row.totalHours, 0)),
    grossPay: Math.round(rows.reduce((sum, row) => sum + row.pay.grossPay, 0) * 100) / 100,
    employeeCount: rows.length,
    missingPayRateCount: rows.filter((row) => row.pay.missingPayRate).length,
  };
}

async function resolveHolidayPayMultiplier(tenantId: string): Promise<number> {
  const settings = await prisma.tenantSetting.findUnique({
    where: { tenantId },
    select: { holidayPayMultiplier: true },
  });

  if (!settings?.holidayPayMultiplier) {
    return 1.5;
  }

  const numeric = Number(settings.holidayPayMultiplier);
  return Number.isFinite(numeric) && numeric > 0 ? numeric : 1.5;
}

export async function getPayrollPreview(
  tenantId: string,
  periodStartInput: string,
  periodEndInput: string,
  format: PayrollExportFormat = "STANDARD"
): Promise<PayrollPreviewResult> {
  const { periodStart, periodEnd } = resolvePayrollRange(
    periodStartInput,
    periodEndInput
  );

  const sheets = await withPrismaRetry(() =>
    fetchApprovedTimesheets(tenantId, periodStart, periodEnd)
  );

  const holidayPayMultiplier = await resolveHolidayPayMultiplier(tenantId);
  const rows = sheets.map((sheet) => toExportRow(sheet, holidayPayMultiplier));

  return {
    periodStart: periodStart.toISOString().slice(0, 10),
    periodEnd: periodEnd.toISOString().slice(0, 10),
    format,
    rows,
    totals: summarizeRows(rows),
  };
}

export async function exportPayrollCsv(
  tenantId: string,
  periodStartInput: string,
  periodEndInput: string,
  format: PayrollExportFormat = "STANDARD",
  exportedById?: string | null
): Promise<{ csv: string; filename: string; exportedCount: number }> {
  const preview = await getPayrollPreview(
    tenantId,
    periodStartInput,
    periodEndInput,
    format
  );

  if (preview.rows.length === 0) {
    throw new ApiError(
      404,
      "No approved timesheets were found for the selected pay period."
    );
  }

  const timesheetIds = preview.rows.map((row) => row.timesheetId);
  const exportedAt = new Date();

  await withPrismaRetry(() =>
    prisma.timesheet.updateMany({
      where: {
        tenantId,
        id: { in: timesheetIds },
        status: "APPROVED",
      },
      data: {
        status: "EXPORTED",
        exportedAt,
      },
    })
  );

  const lockedCount = await prisma.timesheet.count({
    where: {
      tenantId,
      id: { in: timesheetIds },
      status: "EXPORTED",
    },
  });

  if (lockedCount !== timesheetIds.length) {
    throw new ApiError(
      409,
      "Payroll export could not lock all timesheets. Please refresh and retry."
    );
  }

  const filename = buildPayrollFilename(preview.periodStart, preview.periodEnd, format);

  const { recordPayrollExportLog } = await import("@/lib/payroll/integration");
  await recordPayrollExportLog({
    tenantId,
    exportedById: exportedById ?? null,
    periodStart: preview.periodStart,
    periodEnd: preview.periodEnd,
    format,
    rowCount: lockedCount,
    filename,
  });

  return {
    csv: buildPayrollExportFile(preview.rows, format),
    filename,
    exportedCount: lockedCount,
  };
}
