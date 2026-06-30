import { employeeVisibleShiftFilter } from "@/lib/shifts/publish";
import { listDriverAssignedShifts } from "@/lib/shifts/driver-shifts";
import type { ShiftSwapRecord } from "@/lib/shifts/marketplace-types";
import { prisma } from "@/lib/prisma";

export type SwapCandidateShift = {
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

export type EmployeeSwapOptions = {
  myShifts: Awaited<ReturnType<typeof listDriverAssignedShifts>>;
  teamShifts: SwapCandidateShift[];
  mySwaps: ShiftSwapRecord[];
};

function serializeSwap(swap: {
  id: string;
  status: string;
  notes: string | null;
  createdAt: Date;
  requester: {
    id: string;
    firstName: string;
    lastName: string;
    employeeCode: string;
  };
  targetEmployee: {
    id: string;
    firstName: string;
    lastName: string;
    employeeCode: string;
  } | null;
  requesterShift: {
    id: string;
    startTime: Date;
    endTime: Date;
    locationName: string | null;
  };
  targetShift: {
    id: string;
    startTime: Date;
    endTime: Date;
    locationName: string | null;
  } | null;
}): ShiftSwapRecord {
  return {
    id: swap.id,
    status: swap.status,
    notes: swap.notes,
    createdAt: swap.createdAt.toISOString(),
    requester: swap.requester,
    targetEmployee: swap.targetEmployee,
    requesterShift: {
      id: swap.requesterShift.id,
      startTime: swap.requesterShift.startTime.toISOString(),
      endTime: swap.requesterShift.endTime.toISOString(),
      location: swap.requesterShift.locationName,
    },
    targetShift: swap.targetShift
      ? {
          id: swap.targetShift.id,
          startTime: swap.targetShift.startTime.toISOString(),
          endTime: swap.targetShift.endTime.toISOString(),
          location: swap.targetShift.locationName,
        }
      : null,
  };
}

export async function getEmployeeSwapOptions(
  tenantId: string,
  employeeId: string
): Promise<EmployeeSwapOptions> {
  const now = new Date();

  const [myShifts, teamShiftRows, mySwaps] = await Promise.all([
    listDriverAssignedShifts(tenantId, employeeId),
    prisma.shift.findMany({
      where: {
        tenantId,
        status: "ASSIGNED",
        employeeId: { not: employeeId },
        startTime: { gte: now },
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
      orderBy: { startTime: "asc" },
      take: 50,
    }),
    prisma.shiftSwap.findMany({
      where: {
        tenantId,
        OR: [{ requesterId: employeeId }, { targetEmployeeId: employeeId }],
      },
      include: {
        requesterShift: true,
        targetShift: true,
        requester: true,
        targetEmployee: true,
      },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
  ]);

  const upcomingMyShifts = myShifts.filter(
    (shift) =>
      shift.status === "ASSIGNED" && new Date(shift.startTime).getTime() >= now.getTime()
  );

  return {
    myShifts: upcomingMyShifts,
    teamShifts: teamShiftRows
      .filter((shift) => shift.employee)
      .map((shift) => ({
        id: shift.id,
        startTime: shift.startTime.toISOString(),
        endTime: shift.endTime.toISOString(),
        location: shift.locationName,
        employee: shift.employee!,
      })),
    mySwaps: mySwaps.map(serializeSwap),
  };
}
