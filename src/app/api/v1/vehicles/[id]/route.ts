import { ApiError, handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiSession } from "@/lib/auth/api-auth";
import { enrichSessionUser } from "@/lib/auth/dispatcher-auth";
import { buildInitialVehicleMileageData } from "@/lib/fleet/mileage";
import {
  assertValidVehicleUnitNumber,
  isValidVehicleUnitNumber,
  normalizeVehicleUnitNumber,
} from "@/lib/vehicles/codes";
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

    if (
      body.baselineMileage != null &&
      existing.baselineMileage != null &&
      body.baselineMileage !== existing.baselineMileage
    ) {
      throw new ApiError(
        400,
        "Baseline mileage cannot be changed after it has been recorded."
      );
    }

    let nextUnitNumber: string | undefined;
    if (body.unitNumber !== undefined) {
      const normalized = normalizeVehicleUnitNumber(body.unitNumber);
      const current = normalizeVehicleUnitNumber(existing.unitNumber);
      if (normalized !== current) {
        nextUnitNumber = assertValidVehicleUnitNumber(normalized);
      } else if (!isValidVehicleUnitNumber(existing.unitNumber)) {
        nextUnitNumber = existing.unitNumber;
      } else {
        nextUnitNumber = normalized;
      }
    }

    const mileageData =
      body.baselineMileage != null && existing.baselineMileage == null
        ? buildInitialVehicleMileageData(body.baselineMileage)
        : {};

    const vehicle = await withPrismaRetry(() =>
      prisma.vehicle.update({
        where: { id },
        data: {
          unitNumber: nextUnitNumber,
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
          ...mileageData,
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
