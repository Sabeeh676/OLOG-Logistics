import { computeDayPunchMetrics, toDateKey } from "@/lib/attendance/hours";
import { serializeTimePunch } from "@/lib/attendance/types";
import type { TimesheetStatus } from "@/generated/prisma/client";
import { allocatePeriodHours } from "@/lib/holidays/allocate";
import { getHolidayDateKeys } from "@/lib/holidays/service";
import { prisma } from "@/lib/prisma";
import {
  getDaysInPeriod,
  getPayPeriodBounds,
  type PayPeriodBounds,
} from "@/lib/timesheets/pay-period";
import { roundHours } from "@/lib/timesheets/types";

type DayWorkSummary = {
  dateKey: string;
  date: Date;
  totalHours: number;
  breakMinutes: number;
  shiftId: string | null;
};

const MUTABLE_STATUSES: TimesheetStatus[] = ["DRAFT", "REJECTED"];

function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function endOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(23, 59, 59, 999);
  return d;
}

async function findShiftForDay(
  tenantId: string,
  employeeId: string,
  day: Date
): Promise<string | null> {
  const shift = await prisma.shift.findFirst({
    where: {
      tenantId,
      employeeId,
      status: { not: "CANCELLED" },
      startTime: {
        gte: startOfDay(day),
        lte: endOfDay(day),
      },
    },
    orderBy: { startTime: "asc" },
    select: { id: true },
  });

  return shift?.id ?? null;
}

export async function generateTimesheetForEmployee(
  tenantId: string,
  employeeId: string,
  options?: { periodStart?: Date; force?: boolean }
) {
  const bounds: PayPeriodBounds = options?.periodStart
    ? {
        ...getPayPeriodBounds(options.periodStart),
      }
    : getPayPeriodBounds();

  const existing = await prisma.timesheet.findUnique({
    where: {
      tenantId_employeeId_periodStart: {
        tenantId,
        employeeId,
        periodStart: bounds.periodStart,
      },
    },
  });

  if (
    existing &&
    !MUTABLE_STATUSES.includes(existing.status) &&
    !options?.force
  ) {
    return existing;
  }

  const punches = await prisma.timePunch.findMany({
    where: {
      tenantId,
      employeeId,
      punchedAt: {
        gte: bounds.periodStart,
        lte: bounds.periodEnd,
      },
    },
    orderBy: { punchedAt: "asc" },
  });

  const punchesByDate = new Map<string, ReturnType<typeof serializeTimePunch>[]>();
  for (const punch of punches) {
    const key = toDateKey(new Date(punch.punchedAt));
    const bucket = punchesByDate.get(key) ?? [];
    bucket.push(serializeTimePunch(punch));
    punchesByDate.set(key, bucket);
  }

  const days = getDaysInPeriod(bounds.periodStart);
  const daySummaries: DayWorkSummary[] = [];

  for (const day of days) {
    const dateKey = toDateKey(day);
    const dayPunches = punchesByDate.get(dateKey) ?? [];
    const metrics = computeDayPunchMetrics(dayPunches, {
      now: endOfDay(day),
    });
    const shiftId = await findShiftForDay(tenantId, employeeId, day);

    daySummaries.push({
      dateKey,
      date: startOfDay(day),
      totalHours: roundHours(metrics.minutesWorked / 60),
      breakMinutes: metrics.breakMinutes,
      shiftId,
    });
  }

  const holidayDateKeys = await getHolidayDateKeys(
    tenantId,
    bounds.periodStart,
    bounds.periodEnd
  );

  const allocatedDays = allocatePeriodHours(
    daySummaries.map((day) => ({
      dateKey: day.dateKey,
      totalHours: day.totalHours,
    })),
    holidayDateKeys
  ).map((allocation, index) => ({
    ...daySummaries[index],
    ...allocation,
  }));

  const regularHours = roundHours(
    allocatedDays.reduce((sum, day) => sum + day.regularHours, 0)
  );
  const overtimeHours = roundHours(
    allocatedDays.reduce((sum, day) => sum + day.overtimeHours, 0)
  );
  const doubleTimeHours = roundHours(
    allocatedDays.reduce((sum, day) => sum + day.doubleTimeHours, 0)
  );
  const holidayHours = roundHours(
    allocatedDays.reduce((sum, day) => sum + day.holidayHours, 0)
  );
  const totalHours = roundHours(
    regularHours + overtimeHours + doubleTimeHours + holidayHours
  );

  const safeHours = {
    regularHours: Number.isFinite(regularHours) ? regularHours : 0,
    overtimeHours: Number.isFinite(overtimeHours) ? overtimeHours : 0,
    doubleTimeHours: Number.isFinite(doubleTimeHours) ? doubleTimeHours : 0,
    holidayHours: Number.isFinite(holidayHours) ? holidayHours : 0,
    totalHours: Number.isFinite(totalHours) ? totalHours : 0,
  };

  const timesheet = await prisma.$transaction(async (tx) => {
    const sheet = await tx.timesheet.upsert({
      where: {
        tenantId_employeeId_periodStart: {
          tenantId,
          employeeId,
          periodStart: bounds.periodStart,
        },
      },
      create: {
        tenantId,
        employeeId,
        periodStart: bounds.periodStart,
        periodEnd: bounds.periodEnd,
        ...safeHours,
        status: "DRAFT",
        rejectionNote: null,
      },
      update: {
        periodEnd: bounds.periodEnd,
        ...safeHours,
        ...(existing?.status === "REJECTED"
          ? { status: "DRAFT", rejectionNote: null }
          : {}),
      },
    });

    await tx.timesheetEntry.deleteMany({
      where: { timesheetId: sheet.id },
    });

    if (allocatedDays.length > 0) {
      await tx.timesheetEntry.createMany({
        data: allocatedDays.map((day) => ({
          tenantId,
          timesheetId: sheet.id,
          employeeId,
          shiftId: day.shiftId,
          date: day.date,
          regularHours: day.regularHours,
          overtimeHours: day.overtimeHours,
          doubleTimeHours: day.doubleTimeHours,
          holidayHours: day.holidayHours,
          totalHours: day.totalHours,
          breakMinutes: day.breakMinutes,
        })),
      });
    }

    return sheet;
  });

  return timesheet;
}
