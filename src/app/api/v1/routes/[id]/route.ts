import { handleApiError, ApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireCoordinatorSession } from "@/lib/auth/dispatcher-auth";
import {
  assertDriverAssignable,
  assertVehicleAssignable,
} from "@/lib/dispatch/compliance";
import { serializeRoute } from "@/lib/dispatch/types";
import { notifyDriverForRouteChange } from "@/lib/dispatch/notify";
import { prisma } from "@/lib/prisma";
import { resolveTenantId } from "@/lib/tenant/context";
import { updateRouteSchema } from "@/lib/validations/routes";

type RouteContext = { params: Promise<{ id: string }> };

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

export async function GET(_request: Request, context: RouteContext) {
  try {
    await requireCoordinatorSession();
    const tenantId = await resolveTenantId();
    const { id } = await context.params;

    const route = await prisma.route.findFirst({
      where: { id, tenantId },
      include: routeInclude,
    });

    if (!route) {
      throw new ApiError(404, "Route not found");
    }

    return jsonOk(serializeRoute(route));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    await requireCoordinatorSession();
    const tenantId = await resolveTenantId();
    const { id } = await context.params;
    const body = updateRouteSchema.parse(await request.json());

    const existing = await prisma.route.findFirst({ where: { id, tenantId } });
    if (!existing) {
      throw new ApiError(404, "Route not found");
    }

    const nextDriverId =
      body.driverId !== undefined ? body.driverId : existing.driverId;
    const nextVehicleId =
      body.vehicleId !== undefined ? body.vehicleId : existing.vehicleId;
    const nextStatus = body.status ?? existing.status;

    await assertDriverAssignable(tenantId, nextDriverId);
    await assertVehicleAssignable(tenantId, nextVehicleId);

    if (nextStatus === "EN_ROUTE" && (!nextDriverId || !nextVehicleId)) {
      throw new ApiError(
        400,
        "Assign a compliant driver and vehicle before deploying."
      );
    }

    const route = await prisma.route.update({
      where: { id },
      data: {
        origin: body.origin,
        destination: body.destination,
        driverId: body.driverId === null ? null : body.driverId,
        vehicleId: body.vehicleId === null ? null : body.vehicleId,
        notes: body.notes,
        status: body.status,
        ...(body.driverId !== undefined &&
        body.driverId !== existing.driverId &&
        body.driverId
          ? { employeeWorkStatus: "PENDING" as const }
          : {}),
        deployedAt:
          body.status === "EN_ROUTE" && !existing.deployedAt
            ? new Date()
            : undefined,
        deliveredAt:
          body.status === "DELIVERED" && !existing.deliveredAt
            ? new Date()
            : undefined,
      },
      include: routeInclude,
    });

    void notifyDriverForRouteChange({
      tenantId,
      previous: {
        driverId: existing.driverId,
        vehicleId: existing.vehicleId,
        status: existing.status,
      },
      route: {
        id: route.id,
        routeNumber: route.routeNumber,
        origin: route.origin,
        destination: route.destination,
        status: route.status,
        driverId: route.driverId,
        vehicleId: route.vehicleId,
        vehicle: route.vehicle,
      },
    }).catch((error) => {
      console.error("[notify:dispatch-updated]", error);
    });

    return jsonOk(serializeRoute(route));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    await requireCoordinatorSession();
    const tenantId = await resolveTenantId();
    const { id } = await context.params;

    const existing = await prisma.route.findFirst({ where: { id, tenantId } });
    if (!existing) {
      throw new ApiError(404, "Route not found");
    }

    const route = await prisma.route.update({
      where: { id },
      data: { status: "CANCELLED" },
      include: routeInclude,
    });

    return jsonOk(serializeRoute(route));
  } catch (error) {
    return handleApiError(error);
  }
}
