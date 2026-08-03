import { handleApiError, ApiError } from "@/lib/api/errors";
import { requireSchedulingManageAccess } from "@/lib/security/api-access";
import { jsonCreated, jsonOk } from "@/lib/api/response";
import { reconcileUnavailabilityWithWorkSchedules } from "@/lib/availability/prune-work-schedule-conflicts";
import { assertEmployeeAssignableToShift } from "@/lib/shifts/compliance";
import {
  configureUnzonedWorkSchedules,
  DEFAULT_WEEKS_AHEAD,
  scheduleInclude,
  syncAllActiveWorkSchedules,
  syncGeneratedShiftsForSchedule,
} from "@/lib/shifts/work-schedule-sync";
import { DEFAULT_SHIFT_TYPE } from "@/lib/shifts/shift-types";
import {
  parseTimeToMinutes,
  serializeWorkSchedule,
} from "@/lib/shifts/work-schedule-types";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { prisma } from "@/lib/prisma";
import { resolveTenantId, withTenant } from "@/lib/tenant/context";
import { createWorkScheduleSchema } from "@/lib/validations/work-schedules";
import { ensureWorkforceSchedulingSchema } from "@/lib/db/ensure-workforce-schema";
import { isValidTimeZone } from "@/lib/time-zone";

export async function GET(request: Request) {
  try {
    await requireSchedulingManageAccess();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    await ensureWorkforceSchedulingSchema();

    const requestedTimeZone = new URL(request.url).searchParams.get("timeZone");
    if (requestedTimeZone) {
      if (!isValidTimeZone(requestedTimeZone)) {
        throw new ApiError(400, "Invalid time zone.");
      }
      await configureUnzonedWorkSchedules(tenantId, requestedTimeZone);
    }

    await syncAllActiveWorkSchedules(tenantId);

    const schedules = await prisma.employeeWorkSchedule.findMany({
      where: { tenantId, isActive: true },
      include: scheduleInclude,
      orderBy: [{ employee: { lastName: "asc" } }, { startMinutes: "asc" }],
    });

    return jsonOk(schedules.map(serializeWorkSchedule));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireSchedulingManageAccess();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    await ensureWorkforceSchedulingSchema();
    const body = createWorkScheduleSchema.parse(await request.json());

    await assertEmployeeAssignableToShift(tenantId, body.employeeId);

    const startMinutes = parseTimeToMinutes(body.startTime);
    const endMinutes = parseTimeToMinutes(body.endTime);

    const schedule = await prisma.employeeWorkSchedule.create({
      data: withTenant(tenantId, {
        employeeId: body.employeeId,
        daysOfWeek: [...new Set(body.daysOfWeek)].sort((a, b) => a - b),
        startMinutes,
        endMinutes,
        timeZone: body.timeZone ?? "UTC",
        locationName: body.location,
        notes: body.notes,
        shiftType: body.shiftType ?? DEFAULT_SHIFT_TYPE,
        weeksAhead: body.weeksAhead ?? DEFAULT_WEEKS_AHEAD,
        isActive: true,
      }),
      include: scheduleInclude,
    });

    const { created } = await syncGeneratedShiftsForSchedule(tenantId, schedule.id, {
      replacePublished: true,
    });

    await reconcileUnavailabilityWithWorkSchedules(tenantId, body.employeeId);

    return jsonCreated({
      schedule: serializeWorkSchedule(schedule),
      shiftsGenerated: created,
      message: `Permanent schedule saved. ${created} upcoming shift(s) generated.`,
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes("Invalid time")) {
      return handleApiError(new ApiError(400, error.message));
    }
    return handleApiError(error);
  }
}
