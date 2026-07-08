import { handleApiError, ApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiSession } from "@/lib/auth/api-auth";
import { enrichSessionUser } from "@/lib/auth/dispatcher-auth";
import { prisma, withPrismaRetry } from "@/lib/prisma";
import { resolveTenantId } from "@/lib/tenant/context";
import { requirePermission } from "@/lib/security/require-permission";
import { updateVehicleSchema } from "@/lib/validations/vehicles";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  try {
    const session = await requireApiSession();
    const user = await enrichSessionUser(session.user);
    await requirePermission("vehicles.view", user);
    const tenantId = await resolveTenantId();
    const { id } = await context.params;

    const vehicle = await withPrismaRetry(() =>
      prisma.vehicle.findFirst({
        where: { id, tenantId },
      })
    );

    if (!vehicle) {
      throw new ApiError(404, "Vehicle not found");
    }

    return jsonOk(vehicle);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const session = await requireApiSession();
    const user = await enrichSessionUser(session.user);
    await requirePermission("vehicles.manage", user);
    const tenantId = await resolveTenantId();
    const { id } = await context.params;
    const body = updateVehicleSchema.parse(await request.json());

    const existing = await withPrismaRetry(() =>
      prisma.vehicle.findFirst({ where: { id, tenantId } })
    );
    if (!existing) {
      throw new ApiError(404, "Vehicle not found");
    }

    const vehicle = await withPrismaRetry(() =>
      prisma.vehicle.update({
        where: { id },
        data: {
          unitNumber: body.unitNumber,
          make: body.make,
          model: body.model,
          year: body.year,
          licensePlate: body.licensePlate,
          vin: body.vin,
          status: body.status,
          insuranceExpiration: body.insuranceExpiration
            ? new Date(`${body.insuranceExpiration}T00:00:00.000Z`)
            : body.insuranceExpiration === ""
              ? null
              : undefined,
          maintenanceProfileId:
            body.maintenanceProfileId === null
              ? null
              : body.maintenanceProfileId,
        },
      })
    );

    return jsonOk(vehicle);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const session = await requireApiSession();
    const user = await enrichSessionUser(session.user);
    await requirePermission("vehicles.manage", user);
    const tenantId = await resolveTenantId();
    const { id } = await context.params;

    const existing = await withPrismaRetry(() =>
      prisma.vehicle.findFirst({ where: { id, tenantId } })
    );
    if (!existing) {
      throw new ApiError(404, "Vehicle not found");
    }

    await withPrismaRetry(() =>
      prisma.vehicle.update({
        where: { id },
        data: { isActive: false },
      })
    );

    return jsonOk({ id, deactivated: true });
  } catch (error) {
    return handleApiError(error);
  }
}
