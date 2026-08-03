import { resolveShiftPublishFields } from "@/lib/shifts/publish";
import { ApiError } from "@/lib/api/errors";
import { assertEmployeeAssignableToShift } from "@/lib/shifts/compliance";
import { findApprovedLeaveConflicts } from "@/lib/leave/service";
import {
  DEFAULT_WEEKS_AHEAD,
} from "@/lib/shifts/work-schedule-types";
import { prisma } from "@/lib/prisma";
import { withTenant } from "@/lib/tenant/context";
import type { Prisma } from "@/generated/prisma/client";
import {
  addDaysToDateKey,
  dateKeyInTimeZone,
  weekdayForDateKey,
  zonedDateTimeToUtc,
} from "@/lib/time-zone";

const scheduleInclude = {
  employee: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      employeeCode: true,
    },
  },
} as const;

type SyncGeneratedShiftsOptions = {
  tx?: Prisma.TransactionClient;
  /**
   * When true (schedule create/update), replace future generated shifts including
   * published ones — they come back as drafts and need Push updates again.
   * When false (page-load fill), only regenerate unpublished drafts so publishing sticks.
   */
  replacePublished?: boolean;
};

/** Generates upcoming shift rows from a permanent weekly schedule. */
export async function syncGeneratedShiftsForSchedule(
  tenantId: string,
  scheduleId: string,
  options: SyncGeneratedShiftsOptions = {}
) {
  const db = options.tx ?? prisma;
  const replacePublished = options.replacePublished ?? false;

  const schedule = await db.employeeWorkSchedule.findFirst({
    where: { id: scheduleId, tenantId, isActive: true },
  });

  if (!schedule) return { created: 0 };

  try {
    await assertEmployeeAssignableToShift(tenantId, schedule.employeeId);
  } catch (error) {
    // Skip auto-generation when the employee cannot be assigned (onboarding, license, etc.)
    return {
      created: 0,
      skipped: true,
      reason:
        error instanceof Error
          ? error.message
          : "Employee cannot be assigned to generated shifts.",
    };
  }

  const now = new Date();
  const timeZone = schedule.timeZone ?? "UTC";
  const todayKey = dateKeyInTimeZone(now, timeZone);
  const finalDayOffset = schedule.weeksAhead * 7;

  // Page-load sync must not wipe published shifts back to draft.
  await db.shift.deleteMany({
    where: {
      tenantId,
      workScheduleId: scheduleId,
      startTime: { gt: now },
      status: { in: ["ASSIGNED", "UNASSIGNED"] },
      ...(replacePublished ? {} : { publishedAt: null }),
    },
  });

  let created = 0;
  for (let dayOffset = 0; dayOffset <= finalDayOffset; dayOffset += 1) {
    const dateKey = addDaysToDateKey(todayKey, dayOffset);
    if (schedule.daysOfWeek.includes(weekdayForDateKey(dateKey))) {
      const startTime = zonedDateTimeToUtc(
        dateKey,
        schedule.startMinutes,
        timeZone
      );
      const endTime = zonedDateTimeToUtc(dateKey, schedule.endMinutes, timeZone);

      if (endTime <= now) {
        continue;
      }

      if (endTime <= startTime) {
        throw new ApiError(400, "End time must be after start time on the same day.");
      }

      const leaveConflicts = await findApprovedLeaveConflicts(
        tenantId,
        schedule.employeeId,
        startTime,
        endTime
      );
      if (leaveConflicts.length > 0) {
        continue;
      }

      const conflict = await db.shift.findFirst({
        where: {
          tenantId,
          employeeId: schedule.employeeId,
          startTime,
          status: { not: "CANCELLED" },
        },
      });

      if (!conflict) {
        const { evaluateSchedulingHoursCompliance } = await import(
          "@/lib/shifts/hours-compliance"
        );
        const hoursCheck = await evaluateSchedulingHoursCompliance({
          tenantId,
          employeeId: schedule.employeeId,
          shift: { startTime, endTime, breakMinutes: 0 },
        });

        // Permanent schedules must never create shifts over the 60h hard limit.
        if (hoursCheck.blocked) {
          continue;
        }

        const publishFields = await resolveShiftPublishFields(tenantId, {
          hasAssignee: true,
        });
        await db.shift.create({
          data: withTenant(tenantId, {
            employeeId: schedule.employeeId,
            startTime,
            endTime,
            locationName: schedule.locationName,
            notes: schedule.notes,
            shiftType: schedule.shiftType ?? "STANDARD_PARCEL",
            status: "ASSIGNED",
            isOpen: false,
            isRecurring: true,
            recurrenceType: "WEEKLY",
            workScheduleId: scheduleId,
            publishedAt: publishFields.publishedAt,
            publishedByUserId: publishFields.publishedByUserId,
          }),
        });
        created += 1;
      }
    }
  }

  // Keep roster board cells aligned with permanent-schedule shift types.
  try {
    const { syncRosterFromWorkSchedule } = await import(
      "@/lib/roster/sync-from-work-schedule"
    );
    await syncRosterFromWorkSchedule(tenantId, schedule);
  } catch (error) {
    console.error("[work-schedule-sync] roster sync failed", error);
  }

  return { created };
}

/**
 * Existing schedules predate timezone support. Adopt the first scheduling
 * manager's browser zone once. The caller then regenerates recurring shifts.
 */
export async function configureUnzonedWorkSchedules(
  tenantId: string,
  timeZone: string
): Promise<number> {
  const schedules = await prisma.employeeWorkSchedule.findMany({
    where: { tenantId, isActive: true, timeZone: null },
    select: { id: true },
  });
  if (schedules.length === 0) return 0;

  await prisma.employeeWorkSchedule.updateMany({
    where: {
      tenantId,
      isActive: true,
      id: { in: schedules.map((schedule) => schedule.id) },
      timeZone: null,
    },
    data: { timeZone },
  });

  return schedules.length;
}

/** Ensures all active schedules have generated shifts (e.g. on page load). */
export async function syncAllActiveWorkSchedules(tenantId: string) {
  const schedules = await prisma.employeeWorkSchedule.findMany({
    where: { tenantId, isActive: true },
    select: { id: true },
  });

  let totalCreated = 0;
  let skipped = 0;
  for (const schedule of schedules) {
    const result = await syncGeneratedShiftsForSchedule(tenantId, schedule.id);
    totalCreated += result.created;
    if ("skipped" in result && result.skipped) {
      skipped += 1;
    }
  }

  return { schedules: schedules.length, created: totalCreated, skipped };
}

export async function syncWorkSchedulesForEmployee(
  tenantId: string,
  employeeId: string
) {
  const schedules = await prisma.employeeWorkSchedule.findMany({
    where: { tenantId, employeeId, isActive: true },
    select: { id: true },
  });

  for (const schedule of schedules) {
    await syncGeneratedShiftsForSchedule(tenantId, schedule.id);
  }
}

export async function deactivateWorkSchedule(tenantId: string, scheduleId: string) {
  const now = new Date();

  await prisma.$transaction([
    prisma.employeeWorkSchedule.update({
      where: { id: scheduleId },
      data: { isActive: false },
    }),
    prisma.shift.updateMany({
      where: {
        tenantId,
        workScheduleId: scheduleId,
        startTime: { gt: now },
        status: { in: ["ASSIGNED", "UNASSIGNED"] },
      },
      data: { status: "CANCELLED" },
    }),
  ]);
}

export { scheduleInclude, DEFAULT_WEEKS_AHEAD };
