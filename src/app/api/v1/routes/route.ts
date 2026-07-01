import { handleApiError, ApiError } from "@/lib/api/errors";
import { jsonCreated, jsonOk } from "@/lib/api/response";
import { requireCoordinatorSession } from "@/lib/auth/dispatcher-auth";
import {
  assertDriverAssignable,
  assertVehicleAssignable,
} from "@/lib/dispatch/compliance";
import { notifyDriverForRouteChange } from "@/lib/dispatch/notify";
import { syncDispatchRouteSchedule } from "@/lib/dispatch/schedule-sync";
import {
  generateRouteNumber,
  serializeRoute,
} from "@/lib/dispatch/types";
import { ensureDispatchRouteSchema } from "@/lib/db/ensure-dispatch-route-schema";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { parseShiftDateTime } from "@/lib/shifts/types";
import { prisma } from "@/lib/prisma";
import { resolveTenantId, withTenant } from "@/lib/tenant/context";
import { createRouteSchema } from "@/lib/validations/routes";

const routeInclude = {
  driver: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      employeeCode: true,
      licenseExpiration: true,
    },
  },
  vehicle: {
    select: {
      id: true,
      unitNumber: true,
      make: true,
      model: true,
      licensePlate: true,
      insuranceExpiration: true,
    },
  },
} as const;

export async function GET() {
  try {
    await requireCoordinatorSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const routes = await prisma.route.findMany({
      where: { tenantId },
      include: routeInclude,
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    });

    return jsonOk(routes.map(serializeRoute));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireCoordinatorSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    await ensureDispatchRouteSchema();
    const body = createRouteSchema.parse(await request.json());

    const scheduledStartAt = parseShiftDateTime(body.scheduledStartAt);
    const scheduledEndAt = parseShiftDateTime(body.scheduledEndAt);

    if (scheduledEndAt <= scheduledStartAt) {
      throw new ApiError(400, "End time must be after start time.");
    }

    await assertDriverAssignable(tenantId, body.driverId);
    await assertVehicleAssignable(tenantId, body.vehicleId);

    if (body.status === "EN_ROUTE") {
      if (!body.driverId || !body.vehicleId) {
        throw new ApiError(
          400,
          "Assign a compliant driver and vehicle before deploying."
        );
      }
    }

    const route = await prisma.route.create({
      data: withTenant(tenantId, {
        routeNumber: body.routeNumber ?? generateRouteNumber(),
        origin: body.origin,
        destination: body.destination,
        driverId: body.driverId ?? undefined,
        vehicleId: body.vehicleId ?? undefined,
        notes: body.notes,
        scheduledStartAt,
        scheduledEndAt,
        status: body.status,
        deployedAt: body.status === "EN_ROUTE" ? new Date() : undefined,
      }),
      include: routeInclude,
    });

    await syncDispatchRouteSchedule(
      tenantId,
      {
        id: route.id,
        routeNumber: route.routeNumber,
        origin: route.origin,
        destination: route.destination,
        driverId: route.driverId,
        shiftId: route.shiftId,
        scheduledStartAt: route.scheduledStartAt,
        scheduledEndAt: route.scheduledEndAt,
        notes: route.notes,
        status: route.status,
      },
      { publishedByUserId: session.user.id }
    );

    const refreshed = await prisma.route.findUniqueOrThrow({
      where: { id: route.id },
      include: routeInclude,
    });

    void notifyDriverForRouteChange({
      tenantId,
      previous: {
        driverId: null,
        vehicleId: null,
        status: "PENDING",
      },
      route: {
        id: refreshed.id,
        routeNumber: refreshed.routeNumber,
        origin: refreshed.origin,
        destination: refreshed.destination,
        status: refreshed.status,
        driverId: refreshed.driverId,
        vehicleId: refreshed.vehicleId,
        vehicle: refreshed.vehicle,
      },
    }).catch((error) => {
      console.error("[notify:dispatch-assigned]", error);
    });

    return jsonCreated(serializeRoute(refreshed));
  } catch (error) {
    return handleApiError(error);
  }
}
