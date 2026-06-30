import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireCoordinatorSession } from "@/lib/auth/dispatcher-auth";
import {
  listRouteAssignableDrivers,
  listRouteAssignableVehicles,
} from "@/lib/dispatch/route-drivers";
import { serializeRoute } from "@/lib/dispatch/types";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { prisma } from "@/lib/prisma";
import { resolveTenantId } from "@/lib/tenant/context";
import { handleOptionsRequest } from "@/lib/api/handle-options";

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

export async function OPTIONS(request: Request) {
  return handleOptionsRequest(request);
}

/** Mobile — active dispatches plus assignable drivers and vehicles. */
export async function GET() {
  try {
    await requireCoordinatorSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const [routes, drivers, vehicles] = await Promise.all([
      prisma.route.findMany({
        where: { tenantId },
        include: routeInclude,
        orderBy: [{ status: "asc" }, { createdAt: "desc" }],
        take: 100,
      }),
      listRouteAssignableDrivers(tenantId),
      listRouteAssignableVehicles(tenantId),
    ]);

    return jsonOk({
      routes: routes.map(serializeRoute),
      drivers,
      vehicles,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
