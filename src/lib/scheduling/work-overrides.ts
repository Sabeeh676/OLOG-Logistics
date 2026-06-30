import { prisma } from "@/lib/prisma";
import {
  type SchedulingWorkOverrides,
  workDayKey,
} from "@/lib/scheduling/work-overrides.shared";

export type { SchedulingWorkOverrides } from "@/lib/scheduling/work-overrides.shared";
export {
  hasWorkedOnDay,
  toSchedulingWorkOverrides,
  workDayKey,
} from "@/lib/scheduling/work-overrides.shared";

export async function loadSchedulingWorkOverrides(
  tenantId: string
): Promise<SchedulingWorkOverrides> {
  const punches = await prisma.timePunch.findMany({
    where: { tenantId, type: "CLOCK_IN" },
    select: { employeeId: true, shiftId: true, punchedAt: true },
  });

  const workedShiftIds = new Set<string>();
  const workedDayKeys = new Set<string>();

  for (const punch of punches) {
    workedDayKeys.add(workDayKey(punch.employeeId, punch.punchedAt));
    if (punch.shiftId) {
      workedShiftIds.add(punch.shiftId);
    }
  }

  return { workedShiftIds, workedDayKeys };
}

/** Confirms a draft shift when the employee clocks in. */
export async function publishShiftOnClockIn(
  tenantId: string,
  shiftId: string | null | undefined,
  userId: string
): Promise<void> {
  if (!shiftId) return;

  await prisma.shift.updateMany({
    where: {
      id: shiftId,
      tenantId,
      publishedAt: null,
    },
    data: {
      publishedAt: new Date(),
      publishedByUserId: userId,
    },
  });
}

/** Backfill: shifts with a clock-in should not stay draft. */
export async function publishDraftShiftsWithClockIns(tenantId: string): Promise<number> {
  const punches = await prisma.timePunch.findMany({
    where: {
      tenantId,
      type: "CLOCK_IN",
      shiftId: { not: null },
    },
    select: { shiftId: true, userId: true, punchedAt: true },
    orderBy: { punchedAt: "asc" },
  });

  const byShift = new Map<string, { userId: string; punchedAt: Date }>();
  for (const punch of punches) {
    if (!punch.shiftId) continue;
    byShift.set(punch.shiftId, { userId: punch.userId, punchedAt: punch.punchedAt });
  }

  if (byShift.size === 0) return 0;

  let published = 0;
  for (const [shiftId, meta] of byShift) {
    const result = await prisma.shift.updateMany({
      where: { id: shiftId, tenantId, publishedAt: null },
      data: {
        publishedAt: meta.punchedAt,
        publishedByUserId: meta.userId,
      },
    });
    published += result.count;
  }
  return published;
}
