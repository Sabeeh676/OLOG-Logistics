import { prisma } from "@/lib/prisma";

/** Finds an in-progress assigned shift for punch linking. */
export async function findActiveShiftForEmployee(
  tenantId: string,
  employeeId: string
) {
  const now = new Date();

  return prisma.shift.findFirst({
    where: {
      tenantId,
      employeeId,
      status: "ASSIGNED",
      startTime: { lte: now },
      endTime: { gte: now },
    },
    orderBy: { startTime: "desc" },
    select: {
      id: true,
      startTime: true,
      endTime: true,
      locationName: true,
    },
  });
}
