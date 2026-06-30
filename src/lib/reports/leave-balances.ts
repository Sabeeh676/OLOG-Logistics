import { isValidTenantId } from "@/lib/audit/request-meta";
import { formatFullName } from "@/lib/employees/types";
import {
  BALANCE_TRACKED_TYPES,
  isBalanceTrackedLeaveType,
} from "@/lib/leave/balances";
import { LEAVE_TYPE_LABELS } from "@/lib/leave/types";
import { prisma } from "@/lib/prisma";
import type { LeaveType } from "@/generated/prisma/client";

const DEFAULT_ALLOCATIONS: Partial<Record<LeaveType, number>> = {
  PTO: 80,
  SICK: 40,
  VACATION: 40,
  PERSONAL: 24,
};

export type LeaveBalanceReportRow = {
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  leaveType: LeaveType;
  leaveTypeLabel: string;
  allocated: number;
  used: number;
  available: number;
  pendingHours: number;
};

export type LeaveBalancesReportResult = {
  generatedAt: string;
  rows: LeaveBalanceReportRow[];
  summary: Record<
    LeaveType,
    { allocated: number; used: number; available: number; pendingHours: number }
  >;
};

function emptySummary(): LeaveBalancesReportResult["summary"] {
  return {
    PTO: { allocated: 0, used: 0, available: 0, pendingHours: 0 },
    SICK: { allocated: 0, used: 0, available: 0, pendingHours: 0 },
    VACATION: { allocated: 0, used: 0, available: 0, pendingHours: 0 },
    PERSONAL: { allocated: 0, used: 0, available: 0, pendingHours: 0 },
    UNPAID: { allocated: 0, used: 0, available: 0, pendingHours: 0 },
  };
}

export async function getLeaveBalancesReport(
  tenantId: string
): Promise<LeaveBalancesReportResult> {
  const summary = emptySummary();

  if (!isValidTenantId(tenantId)) {
    return { generatedAt: new Date().toISOString(), rows: [], summary };
  }

  const [employees, balances, pendingRequests] = await Promise.all([
    prisma.employee.findMany({
      where: { tenantId, isActive: true },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        employeeCode: true,
      },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    }),
    prisma.leaveBalance.findMany({
      where: {
        tenantId,
        leaveType: { in: BALANCE_TRACKED_TYPES },
      },
    }),
    prisma.leaveRequest.findMany({
      where: { tenantId, status: "PENDING" },
      select: { employeeId: true, leaveType: true, totalHours: true },
    }),
  ]);

  const balanceByKey = new Map(
    balances.map((row) => [`${row.employeeId}:${row.leaveType}`, row])
  );

  const pendingByKey = new Map<string, number>();
  for (const request of pendingRequests) {
    if (!isBalanceTrackedLeaveType(request.leaveType)) continue;
    const key = `${request.employeeId}:${request.leaveType}`;
    pendingByKey.set(key, (pendingByKey.get(key) ?? 0) + request.totalHours);
  }

  const rows: LeaveBalanceReportRow[] = [];

  for (const employee of employees) {
    for (const leaveType of BALANCE_TRACKED_TYPES) {
      const key = `${employee.id}:${leaveType}`;
      const stored = balanceByKey.get(key);
      const allocated = stored?.allocated ?? DEFAULT_ALLOCATIONS[leaveType] ?? 0;
      const used = stored?.used ?? 0;
      const available = stored?.available ?? allocated - used;
      const pendingHours = pendingByKey.get(key) ?? 0;

      rows.push({
        employeeId: employee.id,
        employeeName: formatFullName(employee.firstName, employee.lastName),
        employeeCode: employee.employeeCode,
        leaveType,
        leaveTypeLabel: LEAVE_TYPE_LABELS[leaveType],
        allocated,
        used,
        available,
        pendingHours,
      });

      summary[leaveType].allocated += allocated;
      summary[leaveType].used += used;
      summary[leaveType].available += available;
      summary[leaveType].pendingHours += pendingHours;
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    rows,
    summary,
  };
}

export function leaveBalancesReportToCsv(
  report: LeaveBalancesReportResult
): string {
  const header =
    "Employee Code,Employee Name,Leave Type,Allocated (hrs),Used (hrs),Available (hrs),Pending (hrs)";
  const lines = report.rows.map((row) =>
    [
      row.employeeCode,
      `"${row.employeeName.replace(/"/g, '""')}"`,
      row.leaveTypeLabel,
      row.allocated.toFixed(1),
      row.used.toFixed(1),
      row.available.toFixed(1),
      row.pendingHours.toFixed(1),
    ].join(",")
  );
  return [header, ...lines].join("\n");
}
