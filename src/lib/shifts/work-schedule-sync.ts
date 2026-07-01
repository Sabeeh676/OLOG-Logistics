import { resolveShiftPublishFields } from "@/lib/shifts/publish";
import { ApiError } from "@/lib/api/errors";
import { assertEmployeeAssignableToShift } from "@/lib/shifts/compliance";
import { findApprovedLeaveConflicts } from "@/lib/leave/service";
import {
  applyMinutesToDate,
  DEFAULT_WEEKS_AHEAD,
} from "@/lib/shifts/work-schedule-types";
import { prisma } from "@/lib/prisma";
import { withTenant } from "@/lib/tenant/context";
import type { Prisma } from "@/generated/prisma/client";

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

function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

/** Generates upcoming shift rows from a permanent weekly schedule. */
export async function syncGeneratedShiftsForSchedule(
  tenantId: string,
  scheduleId: string,
  tx?: Prisma.TransactionClient
) {
  const db = tx ?? prisma;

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
  const horizon = new Date(now);
  horizon.setDate(horizon.getDate() + schedule.weeksAhead * 7);

  await db.shift.deleteMany({
    where: {
      tenantId,
      workScheduleId: scheduleId,
      startTime: { gt: now },
      status: { in: ["ASSIGNED", "UNASSIGNED"] },
    },
  });

  let created = 0;
  const cursor = startOfDay(now);

  while (cursor <= horizon) {
    if (schedule.daysOfWeek.includes(cursor.getDay())) {
      const startTime = applyMinutesToDate(cursor, schedule.startMinutes);
      const endTime = applyMinutesToDate(cursor, schedule.endMinutes);

      if (endTime <= now) {
        cursor.setDate(cursor.getDate() + 1);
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
        cursor.setDate(cursor.getDate() + 1);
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

    cursor.setDate(cursor.getDate() + 1);
  }

  return { created };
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
