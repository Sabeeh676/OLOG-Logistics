import { handleApiError } from "@/lib/api/errors";
import { jsonCreated, jsonOk } from "@/lib/api/response";
import { requireApiSession } from "@/lib/auth/api-auth";
import { enrichSessionUser } from "@/lib/auth/dispatcher-auth";
import { buildInitialVehicleMileageData } from "@/lib/fleet/mileage";
import {
  allocateNextVehicleUnitNumber,
  assertActiveVehicleUnitNumberAvailable,
  assertVehicleVinAvailable,
} from "@/lib/vehicles/codes";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { prisma, withPrismaRetry } from "@/lib/prisma";
import { resolveTenantId, withTenant } from "@/lib/tenant/context";
import { requireAnyPermission, requirePermission } from "@/lib/security/require-permission";
import { createVehicleSchema, parseOptionalDateInput } from "@/lib/validations/vehicles";
import { ensureVehicleSchema } from "@/lib/db/ensure-vehicle-schema";
import { appendVehicleStatusHistory } from "@/lib/vehicles/status-history";

export async function GET() {
  try {
    const session = await requireApiSession();
    const user = await enrichSessionUser(session.user);
    await requireAnyPermission(["field.inspections", "vehicles.view"], user);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    await ensureVehicleSchema();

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
    await ensureVehicleSchema();
    const body = createVehicleSchema.parse(await request.json());

    const vin = await assertVehicleVinAvailable(tenantId, body.vin);

    const vehicle = await withPrismaRetry(async () => {
      const recordedAt = new Date();
      const mileageData =
        body.baselineMileage != null
          ? buildInitialVehicleMileageData(body.baselineMileage, recordedAt)
          : {};

      const unitNumber = body.unitNumber
        ? await assertActiveVehicleUnitNumberAvailable(tenantId, body.unitNumber)
        : await allocateNextVehicleUnitNumber(tenantId);

      const onboardedAt = parseOptionalDateInput(body.onboardedAt) ?? null;
      const inServiceAt =
        parseOptionalDateInput(body.inServiceAt) ??
        onboardedAt ??
        (body.status === "ACTIVE" ? recordedAt : null);
      const statusStartAt =
        parseOptionalDateInput(body.statusStartAt) ?? recordedAt;
      const statusNote =
        body.statusReason?.trim() || "Vehicle added to fleet";

      const created = await prisma.vehicle.create({
        data: withTenant(tenantId, {
          unitNumber,
          make: body.make,
          model: body.model,
          year: body.year,
          licensePlate: body.licensePlate,
          vin,
          status: body.status,
          statusReason: statusNote,
          statusStartAt,
          statusEndAt: parseOptionalDateInput(body.statusEndAt) ?? null,
          onboardedAt,
          offboardedAt: parseOptionalDateInput(body.offboardedAt) ?? null,
          inServiceAt,
          vendorName: body.vendorName?.trim() || null,
          insuranceExpiration: body.insuranceExpiration
            ? new Date(`${body.insuranceExpiration}T00:00:00.000Z`)
            : undefined,
          maintenanceProfileId: body.maintenanceProfileId ?? undefined,
          ...mileageData,
        }),
      });

      await appendVehicleStatusHistory({
        tenantId,
        vehicleId: created.id,
        status: created.status,
        note: statusNote,
        startedAt: statusStartAt,
        endedAt: parseOptionalDateInput(body.statusEndAt) ?? null,
        createdById: session.user.id,
      });

      return created;
    });

    return jsonCreated(vehicle);
  } catch (error) {
    return handleApiError(error);
  }
}
