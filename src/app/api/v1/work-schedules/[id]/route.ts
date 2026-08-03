import { handleApiError, ApiError } from "@/lib/api/errors";
import { requireSchedulingManageAccess } from "@/lib/security/api-access";
import { jsonOk } from "@/lib/api/response";
import { reconcileUnavailabilityWithWorkSchedules } from "@/lib/availability/prune-work-schedule-conflicts";
import { assertEmployeeAssignableToShift } from "@/lib/shifts/compliance";
import {
  deactivateWorkSchedule,
  scheduleInclude,
  syncGeneratedShiftsForSchedule,
} from "@/lib/shifts/work-schedule-sync";
import {
  parseTimeToMinutes,
  serializeWorkSchedule,
} from "@/lib/shifts/work-schedule-types";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { prisma } from "@/lib/prisma";
import { resolveTenantId } from "@/lib/tenant/context";
import { updateWorkScheduleSchema } from "@/lib/validations/work-schedules";
import { ensureWorkforceSchedulingSchema } from "@/lib/db/ensure-workforce-schema";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  try {
    await requireSchedulingManageAccess();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    await ensureWorkforceSchedulingSchema();
    const { id } = await context.params;
    const body = updateWorkScheduleSchema.parse(await request.json());

    const existing = await prisma.employeeWorkSchedule.findFirst({
      where: { id, tenantId, isActive: true },
    });

    if (!existing) {
      throw new ApiError(404, "Work schedule not found.");
    }

    if (body.employeeId) {
      await assertEmployeeAssignableToShift(tenantId, body.employeeId);
    }

    const startMinutes = body.startTime
      ? parseTimeToMinutes(body.startTime)
      : existing.startMinutes;
    const endMinutes = body.endTime
      ? parseTimeToMinutes(body.endTime)
      : existing.endMinutes;

    if (endMinutes <= startMinutes) {
      throw new ApiError(400, "End time must be after start time.");
    }

    const schedule = await prisma.employeeWorkSchedule.update({
      where: { id },
      data: {
        employeeId: body.employeeId,
        daysOfWeek: body.daysOfWeek
          ? [...new Set(body.daysOfWeek)].sort((a, b) => a - b)
          : undefined,
        startMinutes,
        endMinutes,
        timeZone: body.timeZone,
        locationName: body.location,
        notes: body.notes,
        shiftType: body.shiftType,
        weeksAhead: body.weeksAhead,
      },
      include: scheduleInclude,
    });

    const { created } = await syncGeneratedShiftsForSchedule(tenantId, schedule.id, {
      replacePublished: true,
    });

    await reconcileUnavailabilityWithWorkSchedules(tenantId, schedule.employeeId);

    return jsonOk({
      schedule: serializeWorkSchedule(schedule),
      shiftsGenerated: created,
      message: `Schedule updated. ${created} upcoming shift(s) refreshed.`,
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes("Invalid time")) {
      return handleApiError(new ApiError(400, error.message));
    }
    return handleApiError(error);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    await requireSchedulingManageAccess();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    await ensureWorkforceSchedulingSchema();
    const { id } = await context.params;

    const existing = await prisma.employeeWorkSchedule.findFirst({
      where: { id, tenantId, isActive: true },
    });

    if (!existing) {
      throw new ApiError(404, "Work schedule not found.");
    }

    await deactivateWorkSchedule(tenantId, id);

    return jsonOk({ message: "Permanent schedule removed. Future auto-shifts cancelled." });
  } catch (error) {
    return handleApiError(error);
  }
}
