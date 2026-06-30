import { handleApiError } from "@/lib/api/errors";
import { jsonCreated, jsonOk } from "@/lib/api/response";
import {
  VEHICLE_READ_ROLES,
  VEHICLE_WRITE_ROLES,
} from "@/lib/auth/vehicle-auth";
import { requireApiRoles } from "@/lib/auth/api-auth";
import { generateUnitNumber } from "@/lib/vehicles/types";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { prisma, withPrismaRetry } from "@/lib/prisma";
import { resolveTenantId, withTenant } from "@/lib/tenant/context";
import { createVehicleSchema } from "@/lib/validations/vehicles";

export async function GET() {
  try {
    await requireApiRoles(VEHICLE_READ_ROLES);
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
    await requireApiRoles(VEHICLE_WRITE_ROLES);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const body = createVehicleSchema.parse(await request.json());

    const vehicle = await withPrismaRetry(async () => {
      const created = await prisma.vehicle.create({
        data: withTenant(tenantId, {
          unitNumber: body.unitNumber ?? generateUnitNumber(),
          make: body.make,
          model: body.model,
          year: body.year,
          licensePlate: body.licensePlate,
          vin: body.vin,
          status: body.status,
          insuranceExpiration: body.insuranceExpiration
            ? new Date(`${body.insuranceExpiration}T00:00:00.000Z`)
            : undefined,
        }),
      });
      return created;
    });

    return jsonCreated(vehicle);
  } catch (error) {
    return handleApiError(error);
  }
}
