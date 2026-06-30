import { formatMinutesAsHours } from "@/lib/attendance/hours";
import { getAttendanceReport } from "@/lib/reports/attendance";
import type { ReportScope } from "@/lib/reports/scope";

function parseHoursLabel(label: string): number {
  const hoursMatch = label.match(/(\d+)h/);
  const minsMatch = label.match(/(\d+)m/);
  return (
    (hoursMatch ? Number(hoursMatch[1]) * 60 : 0) +
    (minsMatch ? Number(minsMatch[1]) : 0)
  );
}

export type AttendanceSummaryRow = {
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  scheduledShifts: number;
  onTime: number;
  late: number;
  absent: number;
  incomplete: number;
  totalMinutesWorked: number;
  hoursWorkedLabel: string;
};

export type AttendanceSummaryReportResult = {
  startDate: string;
  endDate: string;
  rows: AttendanceSummaryRow[];
  summary: {
    employees: number;
    scheduledShifts: number;
    onTime: number;
    late: number;
    absent: number;
    incomplete: number;
    totalMinutesWorked: number;
    hoursWorkedLabel: string;
  };
};

export async function getAttendanceSummaryReport(
  tenantId: string,
  startDate: string,
  endDate: string,
  scope: ReportScope = {}
): Promise<AttendanceSummaryReportResult> {
  const detail = await getAttendanceReport(tenantId, startDate, endDate, scope);

  const byEmployee = new Map<
    string,
    Omit<AttendanceSummaryRow, "hoursWorkedLabel">
  >();

  for (const row of detail.rows) {
    const bucket = byEmployee.get(row.employeeId) ?? {
      employeeId: row.employeeId,
      employeeName: row.employeeName,
      employeeCode: row.employeeCode,
      scheduledShifts: 0,
      onTime: 0,
      late: 0,
      absent: 0,
      incomplete: 0,
      totalMinutesWorked: 0,
    };

    bucket.scheduledShifts += 1;
    if (row.punctuality === "ON_TIME") bucket.onTime += 1;
    if (row.punctuality === "LATE") bucket.late += 1;
    if (row.punctuality === "ABSENT") bucket.absent += 1;
    if (row.punctuality === "INCOMPLETE") bucket.incomplete += 1;
    bucket.totalMinutesWorked += parseHoursLabel(row.hoursWorked);

    byEmployee.set(row.employeeId, bucket);
  }

  const rows: AttendanceSummaryRow[] = [...byEmployee.values()]
    .map((row) => ({
      ...row,
      hoursWorkedLabel: formatMinutesAsHours(row.totalMinutesWorked),
    }))
    .sort((a, b) => a.employeeName.localeCompare(b.employeeName));

  const totalMinutesWorked = rows.reduce(
    (sum, row) => sum + row.totalMinutesWorked,
    0
  );

  return {
    startDate,
    endDate,
    rows,
    summary: {
      employees: rows.length,
      scheduledShifts: detail.summary.scheduledShifts,
      onTime: detail.summary.onTime,
      late: detail.summary.late,
      absent: detail.summary.absent,
      incomplete: detail.summary.incomplete,
      totalMinutesWorked,
      hoursWorkedLabel: formatMinutesAsHours(totalMinutesWorked),
    },
  };
}

export function attendanceSummaryReportToCsv(
  report: AttendanceSummaryReportResult
): string {
  const header =
    "Employee Code,Employee Name,Scheduled Shifts,On Time,Late,Absent,Incomplete,Hours Worked";
  const lines = report.rows.map((row) =>
    [
      row.employeeCode,
      `"${row.employeeName.replace(/"/g, '""')}"`,
      row.scheduledShifts,
      row.onTime,
      row.late,
      row.absent,
      row.incomplete,
      row.hoursWorkedLabel,
    ].join(",")
  );
  return [header, ...lines].join("\n");
}
