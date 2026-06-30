import { getAttendanceReport } from "@/lib/reports/attendance";
import type { ReportScope } from "@/lib/reports/scope";
import type { PunctualityStatus } from "@/lib/attendance/punctuality";
import { PUNCTUALITY_LABELS } from "@/lib/attendance/punctuality";

export type LateNoShowStatus = "LATE" | "ABSENT" | "INCOMPLETE";

export type LateNoShowReportRow = {
  date: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  status: LateNoShowStatus;
  statusLabel: string;
  scheduledStart: string | null;
  clockIn: string | null;
  latenessMinutes: number | null;
  location: string | null;
};

export type LateNoShowReportResult = {
  startDate: string;
  endDate: string;
  rows: LateNoShowReportRow[];
  summary: {
    late: number;
    absent: number;
    incomplete: number;
    total: number;
    avgLatenessMinutes: number | null;
  };
};

const LATE_NO_SHOW_STATUSES = new Set<PunctualityStatus>([
  "LATE",
  "ABSENT",
  "INCOMPLETE",
]);

export async function getLateNoShowReport(
  tenantId: string,
  startDate: string,
  endDate: string,
  scope: ReportScope = {}
): Promise<LateNoShowReportResult> {
  const detail = await getAttendanceReport(tenantId, startDate, endDate, scope);

  const rows: LateNoShowReportRow[] = detail.rows
    .filter((row) => LATE_NO_SHOW_STATUSES.has(row.punctuality))
    .map((row) => ({
      date: row.date,
      employeeId: row.employeeId,
      employeeName: row.employeeName,
      employeeCode: row.employeeCode,
      status: row.punctuality as LateNoShowStatus,
      statusLabel: PUNCTUALITY_LABELS[row.punctuality],
      scheduledStart: row.scheduledStart,
      clockIn: row.clockIn,
      latenessMinutes: row.latenessMinutes,
      location: row.location,
    }));

  let late = 0;
  let absent = 0;
  let incomplete = 0;
  let latenessTotal = 0;
  let latenessCount = 0;

  for (const row of rows) {
    if (row.status === "LATE") {
      late += 1;
      if (row.latenessMinutes != null) {
        latenessTotal += row.latenessMinutes;
        latenessCount += 1;
      }
    }
    if (row.status === "ABSENT") absent += 1;
    if (row.status === "INCOMPLETE") incomplete += 1;
  }

  return {
    startDate,
    endDate,
    rows,
    summary: {
      late,
      absent,
      incomplete,
      total: rows.length,
      avgLatenessMinutes:
        latenessCount > 0 ? Math.round(latenessTotal / latenessCount) : null,
    },
  };
}

export function lateNoShowReportToCsv(report: LateNoShowReportResult): string {
  const header =
    "Date,Employee Code,Employee Name,Status,Late Minutes,Scheduled Start,Clock In,Location";
  const lines = report.rows.map((row) =>
    [
      row.date,
      row.employeeCode,
      `"${row.employeeName.replace(/"/g, '""')}"`,
      row.statusLabel,
      row.latenessMinutes ?? "",
      row.scheduledStart ?? "",
      row.clockIn ?? "",
      row.location ? `"${row.location.replace(/"/g, '""')}"` : "",
    ].join(",")
  );
  return [header, ...lines].join("\n");
}
