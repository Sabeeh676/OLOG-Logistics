import { serializeAvailability } from "@/lib/availability/types";
import { serializeLeaveRequest } from "@/lib/leave/service";
import type { AvailabilityRecord } from "@/lib/availability/types";
import type { LeaveRequestRecord } from "@/lib/leave/types";
import { prisma } from "@/lib/prisma";
import { loadSchedulingWorkOverrides } from "@/lib/scheduling/work-overrides";

const availabilityInclude = {
  employee: {
    select: { firstName: true, lastName: true },
  },
} as const;

const leaveInclude = {
  employee: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      employeeCode: true,
    },
  },
  approvedBy: {
    select: { id: true, email: true },
  },
} as const;

export type SchedulingCalendarContext = {
  availability: AvailabilityRecord[];
  leave: LeaveRequestRecord[];
  workedShiftIds: string[];
  workedDayKeys: string[];
};

/** Loads tenant-wide leave + unavailability for scheduling overlays. */
export async function loadSchedulingCalendarContext(
  tenantId: string
): Promise<SchedulingCalendarContext> {
  const [availabilityRows, leaveRows, workOverrides] = await Promise.all([
    prisma.employeeAvailability.findMany({
      where: { tenantId, isActive: true, kind: "UNAVAILABLE" },
      include: availabilityInclude,
      orderBy: [{ employee: { lastName: "asc" } }, { startMinutes: "asc" }],
    }),
    prisma.leaveRequest.findMany({
      where: { tenantId, status: "APPROVED" },
      include: leaveInclude,
      orderBy: { startDate: "asc" },
    }),
    loadSchedulingWorkOverrides(tenantId),
  ]);

  return {
    availability: availabilityRows.map(serializeAvailability),
    leave: leaveRows.map(serializeLeaveRequest),
    workedShiftIds: [...workOverrides.workedShiftIds],
    workedDayKeys: [...workOverrides.workedDayKeys],
  };
}
