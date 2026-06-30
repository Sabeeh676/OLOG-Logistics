import { calculatePayrollAmounts, formatMoney } from "@/lib/payroll/calculate";
import { formatFullName } from "@/lib/employees/types";
import { isValidTenantId } from "@/lib/audit/request-meta";
import { formatHours } from "@/lib/timesheets/types";
import { prisma } from "@/lib/prisma";
import {
  employeeWhereFromScope,
  shiftWhereFromScope,
  type ReportScope,
} from "@/lib/reports/scope";

export type LaborCostReportRow = {
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  regularHours: number;
  overtimeHours: number;
  doubleTimeHours: number;
  holidayHours: number;
  totalHours: number;
  hourlyRate: number;
  estimatedRegularPay: number;
  estimatedOvertimePay: number;
  estimatedDoubleTimePay: number;
  estimatedHolidayPay: number;
  estimatedGrossPay: number;
  timesheetCount: number;
};

export type LaborCostReportResult = {
  startDate: string;
  endDate: string;
  rows: LaborCostReportRow[];
  totals: {
    regularHours: number;
    overtimeHours: number;
    doubleTimeHours: number;
    holidayHours: number;
    totalHours: number;
    estimatedGrossPay: number;
  };
};

function parseRangeBounds(startDate: string, endDate: string) {
  return {
    start: new Date(`${startDate}T00:00:00`),
    end: new Date(`${endDate}T23:59:59.999`),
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

export async function getLaborCostReport(
  tenantId: string,
  startDate: string,
  endDate: string,
  scope: ReportScope = {}
): Promise<LaborCostReportResult> {
  const emptyTotals = {
    regularHours: 0,
    overtimeHours: 0,
    doubleTimeHours: 0,
    holidayHours: 0,
    totalHours: 0,
    estimatedGrossPay: 0,
  };

  if (!isValidTenantId(tenantId)) {
    return {
      startDate,
      endDate,
      rows: [],
      totals: emptyTotals,
    };
  }

  const { start, end } = parseRangeBounds(startDate, endDate);
  const holidayPayMultiplier = await resolveHolidayPayMultiplier(tenantId);

  const timesheets = await prisma.timesheet.findMany({
    where: {
      tenantId,
      status: { in: ["APPROVED", "EXPORTED"] },
      periodStart: { lte: end },
      periodEnd: { gte: start },
      employee: employeeWhereFromScope(scope),
    },
    include: {
      employee: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          employeeCode: true,
          hourlyRate: true,
          overtimeRate: true,
        },
      },
    },
  });

  const byEmployee = new Map<
    string,
    {
      employee: (typeof timesheets)[0]["employee"];
      regularHours: number;
      overtimeHours: number;
      doubleTimeHours: number;
      holidayHours: number;
      timesheetCount: number;
    }
  >();

  for (const sheet of timesheets) {
    const bucket = byEmployee.get(sheet.employeeId) ?? {
      employee: sheet.employee,
      regularHours: 0,
      overtimeHours: 0,
      doubleTimeHours: 0,
      holidayHours: 0,
      timesheetCount: 0,
    };
    bucket.regularHours += sheet.regularHours;
    bucket.overtimeHours += sheet.overtimeHours;
    bucket.doubleTimeHours += sheet.doubleTimeHours;
    bucket.holidayHours += sheet.holidayHours;
    bucket.timesheetCount += 1;
    byEmployee.set(sheet.employeeId, bucket);
  }

  const rows: LaborCostReportRow[] = [];

  for (const bucket of byEmployee.values()) {
    const pay = calculatePayrollAmounts({
      regularHours: bucket.regularHours,
      overtimeHours: bucket.overtimeHours,
      doubleTimeHours: bucket.doubleTimeHours,
      holidayHours: bucket.holidayHours,
      hourlyRate: bucket.employee.hourlyRate,
      overtimeRate: bucket.employee.overtimeRate,
      holidayPayMultiplier,
    });

    const totalHours =
      bucket.regularHours +
      bucket.overtimeHours +
      bucket.doubleTimeHours +
      bucket.holidayHours;

    rows.push({
      employeeId: bucket.employee.id,
      employeeName: formatFullName(
        bucket.employee.firstName,
        bucket.employee.lastName
      ),
      employeeCode: bucket.employee.employeeCode,
      regularHours: bucket.regularHours,
      overtimeHours: bucket.overtimeHours,
      doubleTimeHours: bucket.doubleTimeHours,
      holidayHours: bucket.holidayHours,
      totalHours,
      hourlyRate: pay.hourlyRate,
      estimatedRegularPay: pay.regularPay,
      estimatedOvertimePay: pay.overtimePay,
      estimatedDoubleTimePay: pay.doubleTimePay,
      estimatedHolidayPay: pay.holidayPay,
      estimatedGrossPay: pay.grossPay,
      timesheetCount: bucket.timesheetCount,
    });
  }

  rows.sort((a, b) => a.employeeName.localeCompare(b.employeeName));

  const totals = rows.reduce(
    (acc, row) => ({
      regularHours: acc.regularHours + row.regularHours,
      overtimeHours: acc.overtimeHours + row.overtimeHours,
      doubleTimeHours: acc.doubleTimeHours + row.doubleTimeHours,
      holidayHours: acc.holidayHours + row.holidayHours,
      totalHours: acc.totalHours + row.totalHours,
      estimatedGrossPay: acc.estimatedGrossPay + row.estimatedGrossPay,
    }),
    emptyTotals
  );

  return { startDate, endDate, rows, totals };
}

export function laborCostReportToCsv(report: LaborCostReportResult): string {
  const header =
    "Employee Code,Employee Name,Regular Hours,Overtime Hours,Double Time Hours,Holiday Hours,Total Hours,Hourly Rate,Est. Regular Pay,Est. OT Pay,Est. DT Pay,Est. Holiday Pay,Est. Gross Pay,Timesheets";
  const lines = report.rows.map((row) =>
    [
      row.employeeCode,
      `"${row.employeeName.replace(/"/g, '""')}"`,
      formatHours(row.regularHours),
      formatHours(row.overtimeHours),
      formatHours(row.doubleTimeHours),
      formatHours(row.holidayHours),
      formatHours(row.totalHours),
      row.hourlyRate.toFixed(2),
      formatMoney(row.estimatedRegularPay),
      formatMoney(row.estimatedOvertimePay),
      formatMoney(row.estimatedDoubleTimePay),
      formatMoney(row.estimatedHolidayPay),
      formatMoney(row.estimatedGrossPay),
      row.timesheetCount,
    ].join(",")
  );
  return [header, ...lines].join("\n");
}
