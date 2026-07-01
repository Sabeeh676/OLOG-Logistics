import { employeeVisibleShiftFilter, publishAssignedDraftShiftsForEmployee } from "@/lib/shifts/publish";
import { prisma } from "@/lib/prisma";
import {
  serializeDriverShift,
  type DriverShiftRecord,
} from "@/lib/shifts/driver-shift";

const driverShiftInclude = {
  employee: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      employeeCode: true,
    },
  },
  location: {
    select: {
      id: true,
      name: true,
      address: true,
      latitude: true,
      longitude: true,
    },
  },
} as const;

/** Returns shifts assigned to a driver/employee with depot details. */
export async function listDriverAssignedShifts(
  tenantId: string,
  employeeId: string
): Promise<DriverShiftRecord[]> {
  await publishAssignedDraftShiftsForEmployee(tenantId, employeeId);

  const shifts = await prisma.shift.findMany({
    where: {
      tenantId,
      employeeId,
      status: { in: ["ASSIGNED", "COMPLETED"] },
      ...employeeVisibleShiftFilter,
    },
    include: driverShiftInclude,
    orderBy: { startTime: "asc" },
  });

  return shifts.map(serializeDriverShift);
}
