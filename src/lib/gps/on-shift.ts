import type { AttendanceStatus } from "@/lib/attendance/types";
import { deriveAttendanceStatus } from "@/lib/attendance/punch-state";
import { prisma } from "@/lib/prisma";

function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

export async function listOnShiftEmployeeIds(
  tenantId: string,
  now = new Date()
): Promise<
  Array<{
    employeeId: string;
    userId: string;
    status: AttendanceStatus;
    shiftId: string | null;
  }>
> {
  const punches = await prisma.timePunch.findMany({
    where: {
      tenantId,
      punchedAt: { gte: startOfDay(now) },
    },
    orderBy: { punchedAt: "desc" },
    select: {
      employeeId: true,
      userId: true,
      type: true,
      shiftId: true,
    },
  });

  const latestByEmployee = new Map<
    string,
    { userId: string; type: (typeof punches)[number]["type"]; shiftId: string | null }
  >();

  for (const punch of punches) {
    if (!latestByEmployee.has(punch.employeeId)) {
      latestByEmployee.set(punch.employeeId, {
        userId: punch.userId,
        type: punch.type,
        shiftId: punch.shiftId,
      });
    }
  }

  const onShift: Array<{
    employeeId: string;
    userId: string;
    status: AttendanceStatus;
    shiftId: string | null;
  }> = [];

  for (const [employeeId, latest] of latestByEmployee) {
    const status = deriveAttendanceStatus({ type: latest.type });
    if (status === "CLOCKED_OUT") continue;

    onShift.push({
      employeeId,
      userId: latest.userId,
      status,
      shiftId: latest.shiftId,
    });
  }

  return onShift;
}
