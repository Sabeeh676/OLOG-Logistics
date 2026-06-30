import { prisma } from "@/lib/prisma";

function minutesOverlap(
  startA: number,
  endA: number,
  startB: number,
  endB: number
): boolean {
  return startA < endB && startB < endA;
}

/**
 * Work schedule = when the employee is expected to work.
 * Stale "unavailable" rows (often from testing the Availability form) should not block those days.
 */
export async function deactivateUnavailabilityOverlappingWorkSchedule(
  tenantId: string,
  employeeId: string,
  daysOfWeek: number[],
  startMinutes: number,
  endMinutes: number
): Promise<number> {
  const rows = await prisma.employeeAvailability.findMany({
    where: {
      tenantId,
      employeeId,
      isActive: true,
      kind: "UNAVAILABLE",
    },
  });

  let deactivated = 0;

  for (const row of rows) {
    let conflictsWithSchedule = false;

    if (row.isRecurring) {
      const sharedDays = row.daysOfWeek.filter((day) => daysOfWeek.includes(day));
      if (
        sharedDays.length > 0 &&
        minutesOverlap(row.startMinutes, row.endMinutes, startMinutes, endMinutes)
      ) {
        conflictsWithSchedule = true;
      }
    }

    if (!conflictsWithSchedule) continue;

    await prisma.employeeAvailability.update({
      where: { id: row.id },
      data: { isActive: false },
    });
    deactivated += 1;
  }

  return deactivated;
}

export async function reconcileUnavailabilityWithWorkSchedules(
  tenantId: string,
  employeeId: string
): Promise<number> {
  const schedules = await prisma.employeeWorkSchedule.findMany({
    where: { tenantId, employeeId, isActive: true },
  });

  let total = 0;
  for (const schedule of schedules) {
    total += await deactivateUnavailabilityOverlappingWorkSchedule(
      tenantId,
      employeeId,
      schedule.daysOfWeek,
      schedule.startMinutes,
      schedule.endMinutes
    );
  }
  return total;
}

export async function reconcileAllTenantWorkSchedules(
  tenantId: string
): Promise<number> {
  const schedules = await prisma.employeeWorkSchedule.findMany({
    where: { tenantId, isActive: true },
    select: { employeeId: true },
    distinct: ["employeeId"],
  });

  let total = 0;
  for (const { employeeId } of schedules) {
    total += await reconcileUnavailabilityWithWorkSchedules(tenantId, employeeId);
  }
  return total;
}
