import { formatFullName } from "@/lib/employees/types";
import { isValidTenantId } from "@/lib/audit/request-meta";
import { formatAppDate } from "@/lib/format/date";
import { prisma } from "@/lib/prisma";
import { employeeWhereFromScope, type ReportScope } from "@/lib/reports/scope";
import { formatHours } from "@/lib/timesheets/types";

export type TimesheetDetailsRow = {
  entryId: string;
  timesheetId: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  date: string;
  regularHours: number;
  overtimeHours: number;
  doubleTimeHours: number;
  holidayHours: number;
  totalHours: number;
  breakMinutes: number;
  timesheetStatus: string;
  locationName: string | null;
};

export type TimesheetDetailsReportResult = {
  startDate: string;
  endDate: string;
  rows: TimesheetDetailsRow[];
  summary: {
    entries: number;
    employees: number;
    totalHours: number;
    regularHours: number;
    overtimeHours: number;
    doubleTimeHours: number;
    holidayHours: number;
  };
};

function parseRangeBounds(startDate: string, endDate: string) {
  return {
    start: new Date(`${startDate}T00:00:00`),
    end: new Date(`${endDate}T23:59:59.999`),
  };
}

export async function getTimesheetDetailsReport(
  tenantId: string,
  startDate: string,
  endDate: string,
  scope: ReportScope = {}
): Promise<TimesheetDetailsReportResult> {
  const emptySummary = {
    entries: 0,
    employees: 0,
    totalHours: 0,
    regularHours: 0,
    overtimeHours: 0,
    doubleTimeHours: 0,
    holidayHours: 0,
  };

  if (!isValidTenantId(tenantId)) {
    return { startDate, endDate, rows: [], summary: emptySummary };
  }

  const { start, end } = parseRangeBounds(startDate, endDate);

  const entries = await prisma.timesheetEntry.findMany({
    where: {
      tenantId,
      date: { gte: start, lte: end },
      timesheet: {
        status: { in: ["APPROVED", "EXPORTED"] },
      },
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
      timesheet: {
        select: { id: true, status: true },
      },
      shift: {
        select: { locationName: true },
      },
    },
    orderBy: [{ date: "asc" }, { employee: { lastName: "asc" } }],
  });

  const employeeIds = new Set<string>();
  let regularHours = 0;
  let overtimeHours = 0;
  let doubleTimeHours = 0;
  let holidayHours = 0;
  let totalHours = 0;

  const rows: TimesheetDetailsRow[] = entries.map((entry) => {
    employeeIds.add(entry.employeeId);
    regularHours += entry.regularHours;
    overtimeHours += entry.overtimeHours;
    doubleTimeHours += entry.doubleTimeHours;
    holidayHours += entry.holidayHours;
    totalHours += entry.totalHours;

    return {
      entryId: entry.id,
      timesheetId: entry.timesheetId,
      employeeId: entry.employeeId,
      employeeName: formatFullName(
        entry.employee.firstName,
        entry.employee.lastName
      ),
      employeeCode: entry.employee.employeeCode,
      date: entry.date.toISOString().slice(0, 10),
      regularHours: entry.regularHours,
      overtimeHours: entry.overtimeHours,
      doubleTimeHours: entry.doubleTimeHours,
      holidayHours: entry.holidayHours,
      totalHours: entry.totalHours,
      breakMinutes: entry.breakMinutes,
      timesheetStatus: entry.timesheet.status,
      locationName: entry.shift?.locationName ?? null,
    };
  });

  return {
    startDate,
    endDate,
    rows,
    summary: {
      entries: rows.length,
      employees: employeeIds.size,
      totalHours,
      regularHours,
      overtimeHours,
      doubleTimeHours,
      holidayHours,
    },
  };
}

export function timesheetDetailsReportToCsv(
  report: TimesheetDetailsReportResult
): string {
  const header =
    "Date,Employee Code,Employee Name,Regular,OT,Double-Time,Holiday,Total,Break (min),Status,Location";
  const lines = report.rows.map((row) =>
    [
      row.date,
      row.employeeCode,
      `"${row.employeeName.replace(/"/g, '""')}"`,
      formatHours(row.regularHours),
      formatHours(row.overtimeHours),
      formatHours(row.doubleTimeHours),
      formatHours(row.holidayHours),
      formatHours(row.totalHours),
      row.breakMinutes,
      row.timesheetStatus,
      row.locationName ? `"${row.locationName.replace(/"/g, '""')}"` : "",
    ].join(",")
  );
  return [header, ...lines].join("\n");
}
