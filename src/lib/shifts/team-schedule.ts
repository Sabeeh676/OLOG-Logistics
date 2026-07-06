import { employeeVisibleShiftFilter } from "@/lib/shifts/publish";
import { getWeekStart } from "@/lib/shifts/types";
import { prisma } from "@/lib/prisma";

export type TeamScheduleShift = {
  id: string;
  startTime: string;
  endTime: string;
  location: string | null;
  employee: {
    id: string;
    firstName: string;
    lastName: string;
    employeeCode: string;
  };
};

export async function listTeamScheduleForWeek(
  tenantId: string,
  weekStartInput: Date
): Promise<TeamScheduleShift[]> {
  const weekStart = getWeekStart(weekStartInput);
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 7);

  const shifts = await prisma.shift.findMany({
    where: {
      tenantId,
      status: "ASSIGNED",
      startTime: { gte: weekStart, lt: weekEnd },
      employeeId: { not: null },
      ...employeeVisibleShiftFilter,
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
    orderBy: [{ startTime: "asc" }],
  });

  return shifts
    .filter((shift) => shift.employee)
    .map((shift) => ({
      id: shift.id,
      startTime: shift.startTime.toISOString(),
      endTime: shift.endTime.toISOString(),
      location: shift.locationName,
      employee: shift.employee!,
    }));
}
