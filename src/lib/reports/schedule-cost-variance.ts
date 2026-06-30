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

export type ScheduleCostVarianceRow = {
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  scheduledHours: number;
  scheduledCost: number;
  actualHours: number;
  actualCost: number;
  varianceHours: number;
  varianceCost: number;
  hourlyRate: number;
};

export type ScheduleCostVarianceReportResult = {
  startDate: string;
  endDate: string;
  rows: ScheduleCostVarianceRow[];
  totals: {
    scheduledHours: number;
    scheduledCost: number;
    actualHours: number;
    actualCost: number;
    varianceHours: number;
    varianceCost: number;
  };
};

function parseRangeBounds(startDate: string, endDate: string) {
  return {
    start: new Date(`${startDate}T00:00:00`),
    end: new Date(`${endDate}T23:59:59.999`),
  };
}

function shiftScheduledHours(
  startTime: Date,
  endTime: Date,
  breakMinutes: number
): number {
  return Math.max(
    0,
    (endTime.getTime() - startTime.getTime()) / (1000 * 60 * 60) -
      breakMinutes / 60
  );
}

async function resolveHolidayPayMultiplier(tenantId: string): Promise<number> {
  const settings = await prisma.tenantSetting.findUnique({
    where: { tenantId },
    select: { holidayPayMultiplier: true },
  });

  if (!settings?.holidayPayMultiplier) return 1.5;
  const numeric = Number(settings.holidayPayMultiplier);
  return Number.isFinite(numeric) && numeric > 0 ? numeric : 1.5;
}

export async function getScheduleCostVarianceReport(
  tenantId: string,
  startDate: string,
  endDate: string,
  scope: ReportScope = {}
): Promise<ScheduleCostVarianceReportResult> {
  const emptyTotals = {
    scheduledHours: 0,
    scheduledCost: 0,
    actualHours: 0,
    actualCost: 0,
    varianceHours: 0,
    varianceCost: 0,
  };

  if (!isValidTenantId(tenantId)) {
    return { startDate, endDate, rows: [], totals: emptyTotals };
  }

  const { start, end } = parseRangeBounds(startDate, endDate);
  const holidayPayMultiplier = await resolveHolidayPayMultiplier(tenantId);

  const [shifts, timesheets] = await Promise.all([
    prisma.shift.findMany({
      where: {
        tenantId,
        employeeId: { not: null },
        status: { in: ["ASSIGNED", "COMPLETED"] },
        startTime: { gte: start, lte: end },
        ...shiftWhereFromScope(scope),
      },
      select: {
        employeeId: true,
        startTime: true,
        endTime: true,
        breakMinutes: true,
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
    }),
    prisma.timesheet.findMany({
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
    }),
  ]);

  type EmployeeBucket = {
    employee: (typeof shifts)[0]["employee"];
    scheduledHours: number;
    scheduledCost: number;
    actualHours: number;
    actualCost: number;
  };

  const byEmployee = new Map<string, EmployeeBucket>();

  for (const shift of shifts) {
    if (!shift.employeeId || !shift.employee) continue;
    const hours = shiftScheduledHours(
      shift.startTime,
      shift.endTime,
      shift.breakMinutes
    );
    const rate = Number(shift.employee.hourlyRate ?? 0);
    const cost = hours * rate;

    const bucket = byEmployee.get(shift.employeeId) ?? {
      employee: shift.employee,
      scheduledHours: 0,
      scheduledCost: 0,
      actualHours: 0,
      actualCost: 0,
    };
    bucket.scheduledHours += hours;
    bucket.scheduledCost += cost;
    byEmployee.set(shift.employeeId, bucket);
  }

  for (const sheet of timesheets) {
    const pay = calculatePayrollAmounts({
      regularHours: sheet.regularHours,
      overtimeHours: sheet.overtimeHours,
      doubleTimeHours: sheet.doubleTimeHours,
      holidayHours: sheet.holidayHours,
      hourlyRate: sheet.employee.hourlyRate,
      overtimeRate: sheet.employee.overtimeRate,
      holidayPayMultiplier,
    });

    const actualHours =
      sheet.regularHours +
      sheet.overtimeHours +
      sheet.doubleTimeHours +
      sheet.holidayHours;

    const bucket = byEmployee.get(sheet.employeeId) ?? {
      employee: sheet.employee,
      scheduledHours: 0,
      scheduledCost: 0,
      actualHours: 0,
      actualCost: 0,
    };
    bucket.actualHours += actualHours;
    bucket.actualCost += pay.grossPay;
    byEmployee.set(sheet.employeeId, bucket);
  }

  const rows: ScheduleCostVarianceRow[] = [...byEmployee.values()]
    .map((bucket) => {
      const hourlyRate = Number(bucket.employee?.hourlyRate ?? 0);
      const varianceHours = bucket.actualHours - bucket.scheduledHours;
      const varianceCost = bucket.actualCost - bucket.scheduledCost;

      return {
        employeeId: bucket.employee!.id,
        employeeName: formatFullName(
          bucket.employee!.firstName,
          bucket.employee!.lastName
        ),
        employeeCode: bucket.employee!.employeeCode,
        scheduledHours: bucket.scheduledHours,
        scheduledCost: bucket.scheduledCost,
        actualHours: bucket.actualHours,
        actualCost: bucket.actualCost,
        varianceHours,
        varianceCost,
        hourlyRate,
      };
    })
    .sort((a, b) => a.employeeName.localeCompare(b.employeeName));

  const totals = rows.reduce(
    (acc, row) => ({
      scheduledHours: acc.scheduledHours + row.scheduledHours,
      scheduledCost: acc.scheduledCost + row.scheduledCost,
      actualHours: acc.actualHours + row.actualHours,
      actualCost: acc.actualCost + row.actualCost,
      varianceHours: acc.varianceHours + row.varianceHours,
      varianceCost: acc.varianceCost + row.varianceCost,
    }),
    emptyTotals
  );

  return { startDate, endDate, rows, totals };
}

export function scheduleCostVarianceReportToCsv(
  report: ScheduleCostVarianceReportResult
): string {
  const header =
    "Employee Code,Employee Name,Scheduled Hours,Scheduled Cost,Actual Hours,Actual Cost,Variance Hours,Variance Cost,Hourly Rate";
  const lines = report.rows.map((row) =>
    [
      row.employeeCode,
      `"${row.employeeName.replace(/"/g, '""')}"`,
      formatHours(row.scheduledHours),
      formatMoney(row.scheduledCost),
      formatHours(row.actualHours),
      formatMoney(row.actualCost),
      formatHours(row.varianceHours),
      formatMoney(row.varianceCost),
      row.hourlyRate.toFixed(2),
    ].join(",")
  );
  return [header, ...lines].join("\n");
}
