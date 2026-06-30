import { formatFullName } from "@/lib/employees/types";
import { isValidTenantId } from "@/lib/audit/request-meta";
import { prisma } from "@/lib/prisma";
import { employeeWhereFromScope, type ReportScope } from "@/lib/reports/scope";
import { formatHours } from "@/lib/timesheets/types";

export type OvertimeSummaryRow = {
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  regularHours: number;
  overtimeHours: number;
  doubleTimeHours: number;
  holidayHours: number;
  totalHours: number;
  overtimeSharePercent: number;
};

export type OvertimeSummaryReportResult = {
  startDate: string;
  endDate: string;
  rows: OvertimeSummaryRow[];
  totals: {
    regularHours: number;
    overtimeHours: number;
    doubleTimeHours: number;
    holidayHours: number;
    totalHours: number;
    overtimeSharePercent: number;
  };
};

function parseRangeBounds(startDate: string, endDate: string) {
  return {
    start: new Date(`${startDate}T00:00:00`),
    end: new Date(`${endDate}T23:59:59.999`),
  };
}

function overtimeShare(overtimeHours: number, totalHours: number): number {
  if (totalHours <= 0) return 0;
  return Math.round((overtimeHours / totalHours) * 1000) / 10;
}

export async function getOvertimeSummaryReport(
  tenantId: string,
  startDate: string,
  endDate: string,
  scope: ReportScope = {}
): Promise<OvertimeSummaryReportResult> {
  const emptyTotals = {
    regularHours: 0,
    overtimeHours: 0,
    doubleTimeHours: 0,
    holidayHours: 0,
    totalHours: 0,
    overtimeSharePercent: 0,
  };

  if (!isValidTenantId(tenantId)) {
    return { startDate, endDate, rows: [], totals: emptyTotals };
  }

  const { start, end } = parseRangeBounds(startDate, endDate);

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
    }
  >();

  for (const sheet of timesheets) {
    const bucket = byEmployee.get(sheet.employeeId) ?? {
      employee: sheet.employee,
      regularHours: 0,
      overtimeHours: 0,
      doubleTimeHours: 0,
      holidayHours: 0,
    };
    bucket.regularHours += sheet.regularHours;
    bucket.overtimeHours += sheet.overtimeHours;
    bucket.doubleTimeHours += sheet.doubleTimeHours;
    bucket.holidayHours += sheet.holidayHours;
    byEmployee.set(sheet.employeeId, bucket);
  }

  const rows: OvertimeSummaryRow[] = [...byEmployee.values()]
    .map((bucket) => {
      const totalHours =
        bucket.regularHours +
        bucket.overtimeHours +
        bucket.doubleTimeHours +
        bucket.holidayHours;
      const otHours = bucket.overtimeHours + bucket.doubleTimeHours;

      return {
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
        overtimeSharePercent: overtimeShare(otHours, totalHours),
      };
    })
    .filter((row) => row.overtimeHours > 0 || row.doubleTimeHours > 0)
    .sort((a, b) => b.overtimeHours + b.doubleTimeHours - (a.overtimeHours + a.doubleTimeHours));

  const totals = rows.reduce(
    (acc, row) => ({
      regularHours: acc.regularHours + row.regularHours,
      overtimeHours: acc.overtimeHours + row.overtimeHours,
      doubleTimeHours: acc.doubleTimeHours + row.doubleTimeHours,
      holidayHours: acc.holidayHours + row.holidayHours,
      totalHours: acc.totalHours + row.totalHours,
      overtimeSharePercent: 0,
    }),
    emptyTotals
  );

  totals.overtimeSharePercent = overtimeShare(
    totals.overtimeHours + totals.doubleTimeHours,
    totals.totalHours
  );

  return { startDate, endDate, rows, totals };
}

export function overtimeSummaryReportToCsv(
  report: OvertimeSummaryReportResult
): string {
  const header =
    "Employee Code,Employee Name,Regular Hours,OT Hours,Double-Time Hours,Holiday Hours,Total Hours,OT Share %";
  const lines = report.rows.map((row) =>
    [
      row.employeeCode,
      `"${row.employeeName.replace(/"/g, '""')}"`,
      formatHours(row.regularHours),
      formatHours(row.overtimeHours),
      formatHours(row.doubleTimeHours),
      formatHours(row.holidayHours),
      formatHours(row.totalHours),
      row.overtimeSharePercent.toFixed(1),
    ].join(",")
  );
  return [header, ...lines].join("\n");
}
