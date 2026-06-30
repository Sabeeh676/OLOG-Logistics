import {
  getAttendanceSnapshot,
  listPunchesForEmployee,
} from "@/lib/attendance/service";
import { prisma } from "@/lib/prisma";
import {
  serializeTimesheet,
} from "@/lib/timesheets/service";
import type { TimesheetRecord } from "@/lib/timesheets/types";
import type { AttendanceSnapshot, TimePunchRecord } from "@/lib/attendance/types";

const timesheetInclude = {
  employee: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
    },
  },
  approvedBy: {
    select: {
      id: true,
      email: true,
    },
  },
  entries: {
    include: {
      shift: {
        select: {
          id: true,
          startTime: true,
          endTime: true,
          locationName: true,
        },
      },
    },
    orderBy: { date: "asc" as const },
  },
};

export type EmployeeTimesheetActivity = {
  today: AttendanceSnapshot;
  timesheets: TimesheetRecord[];
  recentPunches: TimePunchRecord[];
};

/** Mobile §16 — today's punch status plus recent timesheets and punches. */
export async function getEmployeeTimesheetActivity(
  tenantId: string,
  employeeId: string
): Promise<EmployeeTimesheetActivity> {
  const [today, timesheets, recentPunches] = await Promise.all([
    getAttendanceSnapshot(tenantId, employeeId),
    prisma.timesheet.findMany({
      where: { tenantId, employeeId },
      include: timesheetInclude,
      orderBy: { periodStart: "desc" },
      take: 8,
    }),
    listPunchesForEmployee(tenantId, employeeId, { limit: 40 }),
  ]);

  return {
    today,
    timesheets: timesheets.map(serializeTimesheet),
    recentPunches,
  };
}
