import type { RosterBlockType } from "@/generated/prisma/client";
import { ensureRosterSchema } from "@/lib/db/ensure-roster-schema";
import { prisma } from "@/lib/prisma";
import { normalizeRosterWeekStart } from "@/lib/roster/types";
import { parseWorkShiftType } from "@/lib/shifts/shift-types";
import { getWeekStart } from "@/lib/shifts/types";

/**
 * Mirror permanent-schedule working days into the roster board for upcoming weeks.
 * Does not unpublish existing published weeks — only upserts assignment cells.
 */
export async function syncRosterFromWorkSchedule(
  tenantId: string,
  schedule: {
    employeeId: string;
    daysOfWeek: number[];
    weeksAhead: number;
    shiftType?: string | null;
    notes?: string | null;
  }
): Promise<void> {
  await ensureRosterSchema();

  const blockType = parseWorkShiftType(schedule.shiftType) as RosterBlockType;
  const note = schedule.notes?.trim() || null;
  const now = new Date();
  const baseWeek = getWeekStart(now);

  for (let weekOffset = 0; weekOffset < schedule.weeksAhead; weekOffset += 1) {
    const weekDate = new Date(baseWeek);
    weekDate.setDate(baseWeek.getDate() + weekOffset * 7);
    const weekStart = normalizeRosterWeekStart(weekDate);

    let week = await prisma.rosterWeek.findUnique({
      where: {
        tenantId_weekStart: {
          tenantId,
          weekStart,
        },
      },
      select: { id: true },
    });

    if (!week) {
      week = await prisma.rosterWeek.create({
        data: {
          tenantId,
          weekStart,
          status: "DRAFT",
        },
        select: { id: true },
      });
    }

    for (const dayOfWeek of schedule.daysOfWeek) {
      if (dayOfWeek < 0 || dayOfWeek > 6) continue;

      await prisma.rosterAssignment.upsert({
        where: {
          rosterWeekId_employeeId_dayOfWeek: {
            rosterWeekId: week.id,
            employeeId: schedule.employeeId,
            dayOfWeek,
          },
        },
        create: {
          tenantId,
          rosterWeekId: week.id,
          employeeId: schedule.employeeId,
          dayOfWeek,
          blockType,
          note,
        },
        update: {
          blockType,
          note,
        },
      });
    }
  }
}
