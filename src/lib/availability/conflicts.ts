import { availabilityAppliesToShift } from "@/lib/scheduling/calendar-overlays";
import { prisma } from "@/lib/prisma";

export async function findAvailabilityConflicts(
  tenantId: string,
  employeeId: string,
  startTime: Date,
  endTime: Date
) {
  const rows = await prisma.employeeAvailability.findMany({
    where: { tenantId, employeeId, isActive: true, kind: "UNAVAILABLE" },
  });

  return rows.filter((row) => availabilityAppliesToShift(row, startTime, endTime));
}
