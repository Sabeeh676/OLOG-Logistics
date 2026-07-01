import { ApiError } from "@/lib/api/errors";
import { ensureWorkforceSchedulingSchema } from "@/lib/db/ensure-workforce-schema";
import { ensureDispatchRouteSchema } from "@/lib/db/ensure-dispatch-route-schema";
import { assertEmployeeAssignableToShift } from "@/lib/shifts/compliance";
import { resolveShiftPublishFields } from "@/lib/shifts/publish";
import { deriveShiftStatus } from "@/lib/shifts/types";
import type { RouteStatus } from "@/lib/dispatch/types";
import { prisma } from "@/lib/prisma";
import { withTenant } from "@/lib/tenant/context";

type DispatchScheduleRoute = {
  id: string;
  routeNumber: string;
  origin: string;
  destination: string;
  driverId: string | null;
  shiftId: string | null;
  scheduledStartAt: Date | null;
  scheduledEndAt: Date | null;
  notes: string | null;
  status: RouteStatus;
};

function buildDispatchShiftNotes(route: DispatchScheduleRoute): string {
  const header = `Dispatch ${route.routeNumber}: ${route.origin} → ${route.destination}`;
  return route.notes?.trim() ? `${header}\n${route.notes.trim()}` : header;
}

function shouldMaintainShift(route: DispatchScheduleRoute): boolean {
  return (
    route.status !== "CANCELLED" &&
    Boolean(route.driverId) &&
    route.scheduledStartAt != null &&
    route.scheduledEndAt != null
  );
}

export async function syncDispatchRouteSchedule(
  tenantId: string,
  route: DispatchScheduleRoute,
  options?: { publishedByUserId?: string | null }
): Promise<string | null> {
  await ensureWorkforceSchedulingSchema();
  await ensureDispatchRouteSchema();

  if (route.status === "CANCELLED") {
    if (route.shiftId) {
      await prisma.shift.updateMany({
        where: { id: route.shiftId, tenantId },
        data: { status: "CANCELLED" },
      });
    }
    return route.shiftId;
  }

  if (route.status === "DELIVERED" && route.shiftId) {
    await prisma.shift.updateMany({
      where: { id: route.shiftId, tenantId },
      data: { status: "COMPLETED" },
    });
    return route.shiftId;
  }

  if (!shouldMaintainShift(route)) {
    if (route.shiftId) {
      await prisma.shift.updateMany({
        where: { id: route.shiftId, tenantId },
        data: { status: "CANCELLED", employeeId: null },
      });
      await prisma.route.update({
        where: { id: route.id },
        data: { shiftId: null },
      });
    }
    return null;
  }

  const startTime = route.scheduledStartAt!;
  const endTime = route.scheduledEndAt!;

  if (endTime <= startTime) {
    throw new ApiError(400, "Dispatch end time must be after the start time.");
  }

  await assertEmployeeAssignableToShift(
    tenantId,
    route.driverId,
    {
      startTime,
      endTime,
      shiftId: route.shiftId ?? undefined,
    }
  );

  const publishFields = await resolveShiftPublishFields(tenantId, {
    hasAssignee: true,
    publishedByUserId: options?.publishedByUserId ?? null,
  });

  const shiftData = {
    employeeId: route.driverId!,
    startTime,
    endTime,
    locationName: route.origin,
    notes: buildDispatchShiftNotes(route),
    status: deriveShiftStatus(route.driverId),
    isOpen: false,
    publishedAt: publishFields.publishedAt,
    publishedByUserId: publishFields.publishedByUserId,
  };

  if (route.shiftId) {
    const existing = await prisma.shift.findFirst({
      where: { id: route.shiftId, tenantId },
      select: { id: true },
    });

    if (existing) {
      await prisma.shift.update({
        where: { id: route.shiftId },
        data: shiftData,
      });
      return route.shiftId;
    }
  }

  const shift = await prisma.shift.create({
    data: withTenant(tenantId, shiftData),
  });

  await prisma.route.update({
    where: { id: route.id },
    data: { shiftId: shift.id },
  });

  return shift.id;
}
