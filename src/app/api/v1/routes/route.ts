import { handleApiError, ApiError } from "@/lib/api/errors";
import { jsonCreated, jsonOk } from "@/lib/api/response";
import { requireCoordinatorSession } from "@/lib/auth/dispatcher-auth";
import {
  assertDriverAssignable,
  assertVehicleAssignable,
} from "@/lib/dispatch/compliance";
import { notifyDriverForRouteChange } from "@/lib/dispatch/notify";
import {
  generateRouteNumber,
  serializeRoute,
} from "@/lib/dispatch/types";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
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
    await requireCoordinatorSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const body = createRouteSchema.parse(await request.json());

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
        status: body.status,
        deployedAt: body.status === "EN_ROUTE" ? new Date() : undefined,
      }),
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
      console.error("[notify:dispatch-assigned]", error);
    });

    return jsonCreated(serializeRoute(route));
  } catch (error) {
    return handleApiError(error);
  }
}
