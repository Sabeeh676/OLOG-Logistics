import { handleApiError } from "@/lib/api/errors";
import { jsonCreated, jsonOk } from "@/lib/api/response";
import { requireApiSession } from "@/lib/auth/api-auth";
import { enrichSessionUser } from "@/lib/auth/dispatcher-auth";
import { buildInitialVehicleMileageData } from "@/lib/fleet/mileage";
import {
  allocateNextVehicleUnitNumber,
  assertValidVehicleUnitNumber,
} from "@/lib/vehicles/codes";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { prisma, withPrismaRetry } from "@/lib/prisma";
import { resolveTenantId, withTenant } from "@/lib/tenant/context";
import { requireAnyPermission, requirePermission } from "@/lib/security/require-permission";
import { createVehicleSchema } from "@/lib/validations/vehicles";

export async function GET() {
  try {
    const session = await requireApiSession();
    const user = await enrichSessionUser(session.user);
    await requireAnyPermission(["field.inspections", "vehicles.view"], user);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const vehicles = await withPrismaRetry(() =>
      prisma.vehicle.findMany({
        where: { tenantId },
        orderBy: [{ isActive: "desc" }, { unitNumber: "asc" }],
      })
    );

    return jsonOk(vehicles);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireApiSession();
    const user = await enrichSessionUser(session.user);
    await requirePermission("vehicles.manage", user);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const body = createVehicleSchema.parse(await request.json());

    const unitNumber = body.unitNumber
      ? assertValidVehicleUnitNumber(body.unitNumber)
      : undefined;

    const vehicle = await withPrismaRetry(async () => {
      const recordedAt = new Date();
      const mileageData =
        body.baselineMileage != null
          ? buildInitialVehicleMileageData(body.baselineMileage, recordedAt)
          : {};

      const created = await prisma.vehicle.create({
        data: withTenant(tenantId, {
          unitNumber:
            unitNumber ?? (await allocateNextVehicleUnitNumber(tenantId)),
          make: body.make,
          model: body.model,
          year: body.year,
          licensePlate: body.licensePlate,
          vin: body.vin,
          status: body.status,
          insuranceExpiration: body.insuranceExpiration
            ? new Date(`${body.insuranceExpiration}T00:00:00.000Z`)
            : undefined,
          maintenanceProfileId: body.maintenanceProfileId ?? undefined,
          ...mileageData,
        }),
      });
      return created;
    });

    return jsonCreated(vehicle);
  } catch (error) {
    return handleApiError(error);
  }
}
