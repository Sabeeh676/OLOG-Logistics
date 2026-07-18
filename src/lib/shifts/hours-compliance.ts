import { ApiError } from "@/lib/api/errors";
import { getPayPeriodBounds } from "@/lib/timesheets/pay-period";
import { ensureWorkforceSchedulingSchema } from "@/lib/db/ensure-workforce-schema";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import {
  PAYDAY_WEEK_MAX_DAYS_BEFORE_ACK,
  PAYDAY_WEEK_OT_THRESHOLD_HOURS,
  ROLLING_7_DAY_MAX_HOURS,
} from "@/lib/shifts/hours-limits";

export {
  PAYDAY_WEEK_MAX_DAYS_BEFORE_ACK,
  PAYDAY_WEEK_OT_THRESHOLD_HOURS,
  ROLLING_7_DAY_MAX_HOURS,
} from "@/lib/shifts/hours-limits";

export type SchedulingAcknowledgmentType =
  | "OVER_40_HOURS"
  | "OVER_4_DAYS_IN_WEEK";

export type ShiftHoursWindow = {
  startTime: Date;
  endTime: Date;
  breakMinutes?: number;
};

export type SchedulingComplianceWarning = {
  type: SchedulingAcknowledgmentType;
  message: string;
  scheduledHours?: number;
  scheduledDays?: number;
};

export type SchedulingComplianceResult = {
  blocked: boolean;
  blockMessage?: string;
  warnings: SchedulingComplianceWarning[];
};

function shiftNetHours(shift: ShiftHoursWindow): number {
  const ms = shift.endTime.getTime() - shift.startTime.getTime();
  const hours = ms / (1000 * 60 * 60);
  const breakHours = (shift.breakMinutes ?? 0) / 60;
  return Math.max(0, hours - breakHours);
}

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

function dateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function distinctCalendarDays(shifts: { startTime: Date }[]): number {
  return new Set(shifts.map((shift) => dateKey(shift.startTime))).size;
}

async function listAssignedShiftsForEmployee(
  tenantId: string,
  employeeId: string,
  windowStart: Date,
  windowEnd: Date,
  excludeShiftId?: string
) {
  return prisma.shift.findMany({
    where: {
      tenantId,
      employeeId,
      status: { in: ["ASSIGNED", "COMPLETED"] },
      startTime: { gte: windowStart, lte: windowEnd },
      ...(excludeShiftId ? { id: { not: excludeShiftId } } : {}),
    },
    select: {
      id: true,
      startTime: true,
      endTime: true,
      breakMinutes: true,
    },
    orderBy: { startTime: "asc" },
  });
}

export function sumShiftHours(shifts: ShiftHoursWindow[]): number {
  return shifts.reduce((total, shift) => total + shiftNetHours(shift), 0);
}

export async function evaluateSchedulingHoursCompliance(input: {
  tenantId: string;
  employeeId: string;
  shift: ShiftHoursWindow;
  excludeShiftId?: string;
}): Promise<SchedulingComplianceResult> {
  const { tenantId, employeeId, shift, excludeShiftId } = input;

  const rollingStart = startOfDay(new Date(shift.startTime));
  rollingStart.setDate(rollingStart.getDate() - 6);

  const rollingEnd = endOfDay(shift.endTime);

  const { periodStart, periodEnd } = getPayPeriodBounds(shift.startTime);

  const [rollingShifts, paydayShifts] = await Promise.all([
    listAssignedShiftsForEmployee(
      tenantId,
      employeeId,
      rollingStart,
      rollingEnd,
      excludeShiftId
    ),
    listAssignedShiftsForEmployee(
      tenantId,
      employeeId,
      periodStart,
      periodEnd,
      excludeShiftId
    ),
  ]);

  const projectedRolling = [...rollingShifts, shift];
  const projectedPayday = [...paydayShifts, shift];

  const rollingHours = sumShiftHours(projectedRolling);
  const paydayHours = sumShiftHours(projectedPayday);
  const paydayDays = distinctCalendarDays(projectedPayday);

  if (rollingHours > ROLLING_7_DAY_MAX_HOURS) {
    return {
      blocked: true,
      blockMessage: `Cannot schedule: ${rollingHours.toFixed(1)}h in the rolling 7-day window exceeds the ${ROLLING_7_DAY_MAX_HOURS}h maximum. Anything over ${ROLLING_7_DAY_MAX_HOURS}h is not allowed.`,
      warnings: [],
    };
  }

  const warnings: SchedulingComplianceWarning[] = [];

  if (paydayHours > PAYDAY_WEEK_OT_THRESHOLD_HOURS) {
    warnings.push({
      type: "OVER_40_HOURS",
      message: `This assignment brings the payday week to ${paydayHours.toFixed(1)} scheduled hours (over ${PAYDAY_WEEK_OT_THRESHOLD_HOURS}h). Acknowledgment is required.`,
      scheduledHours: paydayHours,
    });
  }

  if (paydayDays > PAYDAY_WEEK_MAX_DAYS_BEFORE_ACK) {
    warnings.push({
      type: "OVER_4_DAYS_IN_WEEK",
      message: `This assignment schedules the employee on ${paydayDays} days this payday week (more than ${PAYDAY_WEEK_MAX_DAYS_BEFORE_ACK}). Acknowledgment is required.`,
      scheduledDays: paydayDays,
    });
  }

  return { blocked: false, warnings };
}

export async function recordSchedulingAcknowledgments(input: {
  tenantId: string;
  employeeId: string;
  shiftId?: string;
  paydayWeekStart: Date;
  acknowledgedByUserId: string;
  types: SchedulingAcknowledgmentType[];
  details?: Record<string, unknown>;
}): Promise<void> {
  if (input.types.length === 0) return;

  await ensureWorkforceSchedulingSchema();

  await prisma.schedulingComplianceAcknowledgment.createMany({
    data: input.types.map((type) => ({
      tenantId: input.tenantId,
      employeeId: input.employeeId,
      shiftId: input.shiftId ?? null,
      acknowledgmentType: type,
      paydayWeekStart: input.paydayWeekStart,
      acknowledgedByUserId: input.acknowledgedByUserId,
      details: (input.details ?? undefined) as Prisma.InputJsonValue | undefined,
    })),
  });
}

export async function assertSchedulingHoursCompliance(input: {
  tenantId: string;
  employeeId: string;
  shift: ShiftHoursWindow;
  excludeShiftId?: string;
  acknowledgments?: SchedulingAcknowledgmentType[];
  acknowledgedByUserId?: string;
  shiftIdForRecord?: string;
}): Promise<void> {
  const result = await evaluateSchedulingHoursCompliance(input);

  if (result.blocked) {
    throw new ApiError(400, result.blockMessage ?? "Scheduling hours limit exceeded.", {
      code: "SCHEDULING_HOURS_BLOCKED",
      limitHours: ROLLING_7_DAY_MAX_HOURS,
    });
  }

  if (result.warnings.length === 0) {
    return;
  }

  const provided = new Set(input.acknowledgments ?? []);
  const missing = result.warnings.filter((warning) => !provided.has(warning.type));

  if (missing.length > 0) {
    throw new ApiError(409, "Scheduling acknowledgment required.", {
      code: "SCHEDULING_ACK_REQUIRED",
      warnings: result.warnings,
    });
  }

  if (input.acknowledgedByUserId) {
    const { periodStart } = getPayPeriodBounds(input.shift.startTime);
    await recordSchedulingAcknowledgments({
      tenantId: input.tenantId,
      employeeId: input.employeeId,
      shiftId: input.shiftIdForRecord,
      paydayWeekStart: periodStart,
      acknowledgedByUserId: input.acknowledgedByUserId,
      types: result.warnings.map((warning) => warning.type),
      details: {
        warnings: result.warnings,
      },
    });
  }
}

export async function assertPaydayWeekHoursAfterSwap(input: {
  tenantId: string;
  employeeId: string;
  incomingShift: ShiftHoursWindow;
  outgoingShiftId: string;
}): Promise<void> {
  const result = await evaluateSchedulingHoursCompliance({
    tenantId: input.tenantId,
    employeeId: input.employeeId,
    shift: input.incomingShift,
    excludeShiftId: input.outgoingShiftId,
  });

  if (result.blocked) {
    throw new ApiError(
      400,
      result.blockMessage ?? "Swap would exceed rolling hours limit.",
      { code: "SCHEDULING_HOURS_BLOCKED", limitHours: ROLLING_7_DAY_MAX_HOURS }
    );
  }

  const over40 = result.warnings.find((w) => w.type === "OVER_40_HOURS");
  if (over40) {
    throw new ApiError(
      400,
      `Swap would schedule this employee for ${over40.scheduledHours?.toFixed(1)}h this payday week (over ${PAYDAY_WEEK_OT_THRESHOLD_HOURS}h overtime threshold).`,
      { code: "SCHEDULING_HOURS_BLOCKED", limitHours: PAYDAY_WEEK_OT_THRESHOLD_HOURS }
    );
  }
}
