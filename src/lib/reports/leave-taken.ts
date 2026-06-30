import { formatFullName } from "@/lib/employees/types";
import { isValidTenantId } from "@/lib/audit/request-meta";
import { LEAVE_STATUS_LABELS, LEAVE_TYPE_LABELS } from "@/lib/leave/types";
import { prisma } from "@/lib/prisma";
import { employeeWhereFromScope, type ReportScope } from "@/lib/reports/scope";
import { formatHours } from "@/lib/timesheets/types";

export type LeaveTakenRow = {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  leaveType: string;
  leaveTypeLabel: string;
  startDate: string;
  endDate: string;
  totalHours: number;
  status: string;
  statusLabel: string;
  reason: string | null;
};

export type LeaveTakenReportResult = {
  startDate: string;
  endDate: string;
  rows: LeaveTakenRow[];
  summary: {
    requests: number;
    totalHours: number;
    byType: Record<string, number>;
  };
};

function parseRangeBounds(startDate: string, endDate: string) {
  return {
    start: new Date(`${startDate}T00:00:00`),
    end: new Date(`${endDate}T23:59:59.999`),
  };
}

export async function getLeaveTakenReport(
  tenantId: string,
  startDate: string,
  endDate: string,
  scope: ReportScope = {}
): Promise<LeaveTakenReportResult> {
  const emptySummary = { requests: 0, totalHours: 0, byType: {} as Record<string, number> };

  if (!isValidTenantId(tenantId)) {
    return { startDate, endDate, rows: [], summary: emptySummary };
  }

  const { start, end } = parseRangeBounds(startDate, endDate);

  const requests = await prisma.leaveRequest.findMany({
    where: {
      tenantId,
      status: "APPROVED",
      startDate: { lte: end },
      endDate: { gte: start },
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
    orderBy: [{ startDate: "asc" }, { employee: { lastName: "asc" } }],
  });

  const byType: Record<string, number> = {};
  let totalHours = 0;

  const rows: LeaveTakenRow[] = requests.map((request) => {
    totalHours += request.totalHours;
    byType[request.leaveType] = (byType[request.leaveType] ?? 0) + request.totalHours;

    return {
      id: request.id,
      employeeId: request.employeeId,
      employeeName: formatFullName(
        request.employee.firstName,
        request.employee.lastName
      ),
      employeeCode: request.employee.employeeCode,
      leaveType: request.leaveType,
      leaveTypeLabel: LEAVE_TYPE_LABELS[request.leaveType],
      startDate: request.startDate.toISOString().slice(0, 10),
      endDate: request.endDate.toISOString().slice(0, 10),
      totalHours: request.totalHours,
      status: request.status,
      statusLabel: LEAVE_STATUS_LABELS[request.status],
      reason: request.reason,
    };
  });

  return {
    startDate,
    endDate,
    rows,
    summary: {
      requests: rows.length,
      totalHours,
      byType,
    },
  };
}

export function leaveTakenReportToCsv(report: LeaveTakenReportResult): string {
  const header =
    "Employee Code,Employee Name,Leave Type,Start Date,End Date,Hours,Status,Reason";
  const lines = report.rows.map((row) =>
    [
      row.employeeCode,
      `"${row.employeeName.replace(/"/g, '""')}"`,
      row.leaveTypeLabel,
      row.startDate,
      row.endDate,
      formatHours(row.totalHours),
      row.statusLabel,
      row.reason ? `"${row.reason.replace(/"/g, '""')}"` : "",
    ].join(",")
  );
  return [header, ...lines].join("\n");
}
