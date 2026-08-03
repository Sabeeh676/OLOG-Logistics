import { ApiError, handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiSession } from "@/lib/auth/api-auth";
import { enrichSessionUser } from "@/lib/auth/dispatcher-auth";
import { buildInitialVehicleMileageData } from "@/lib/fleet/mileage";
import {
  assertActiveVehicleUnitNumberAvailable,
  assertVehicleVinAvailable,
  isValidVehicleUnitNumber,
  normalizeVehicleUnitNumber,
} from "@/lib/vehicles/codes";
import { prisma, withPrismaRetry } from "@/lib/prisma";
import { resolveTenantId } from "@/lib/tenant/context";
import { requirePermission } from "@/lib/security/require-permission";
import {
  deactivateVehicleSchema,
  updateVehicleSchema,
  parseOptionalDateInput,
} from "@/lib/validations/vehicles";
import { ensureVehicleSchema } from "@/lib/db/ensure-vehicle-schema";
import { appendVehicleStatusHistory } from "@/lib/vehicles/status-history";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  try {
    const session = await requireApiSession();
    const user = await enrichSessionUser(session.user);
    await requirePermission("vehicles.view", user);
    const tenantId = await resolveTenantId();
    await ensureVehicleSchema();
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
    await ensureVehicleSchema();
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
        nextUnitNumber = await assertActiveVehicleUnitNumberAvailable(
          tenantId,
          normalized,
          { excludeVehicleId: id }
        );
      } else if (!isValidVehicleUnitNumber(existing.unitNumber)) {
        nextUnitNumber = existing.unitNumber;
      } else {
        nextUnitNumber = normalized;
      }
    }

    let nextVin: string | undefined;
    if (body.vin !== undefined) {
      nextVin = await assertVehicleVinAvailable(tenantId, body.vin, {
        excludeVehicleId: id,
      });
    }

    const mileageData =
      body.baselineMileage != null && existing.baselineMileage == null
        ? buildInitialVehicleMileageData(body.baselineMileage)
        : {};

    const nextStatus = body.status ?? existing.status;
    const statusChanged = body.status !== undefined && body.status !== existing.status;
    const statusNote = body.statusReason?.trim() || "";

    if (statusChanged && !statusNote) {
      throw new ApiError(400, "Enter a note explaining this vehicle state change.");
    }

    const statusStartAt =
      parseOptionalDateInput(body.statusStartAt) ??
      (statusChanged ? new Date() : undefined);

    const vehicle = await withPrismaRetry(() =>
      prisma.vehicle.update({
        where: { id },
        data: {
          unitNumber: nextUnitNumber,
          make: body.make,
          model: body.model,
          year: body.year,
          licensePlate: body.licensePlate,
          vin: nextVin,
          status: body.status,
          statusReason:
            body.statusReason === undefined
              ? undefined
              : body.statusReason.trim() || null,
          statusStartAt,
          statusEndAt: parseOptionalDateInput(body.statusEndAt),
          onboardedAt: parseOptionalDateInput(body.onboardedAt),
          offboardedAt: parseOptionalDateInput(body.offboardedAt),
          inServiceAt: parseOptionalDateInput(body.inServiceAt),
          vendorName:
            body.vendorName === undefined
              ? undefined
              : body.vendorName.trim() || null,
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

    if (statusChanged) {
      await appendVehicleStatusHistory({
        tenantId,
        vehicleId: id,
        status: nextStatus,
        note: statusNote,
        startedAt: statusStartAt instanceof Date ? statusStartAt : new Date(),
        endedAt: parseOptionalDateInput(body.statusEndAt) ?? null,
        createdById: session.user.id,
      });
    }

    return jsonOk(vehicle);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const session = await requireApiSession();
    const user = await enrichSessionUser(session.user);
    await requirePermission("vehicles.manage", user);
    const tenantId = await resolveTenantId();
    await ensureVehicleSchema();
    const { id } = await context.params;

    let note = "Vehicle deactivated / out of service";
    let offboardedAt: Date | null = new Date();
    const rawText = await request.text();
    if (rawText.trim()) {
      const body = deactivateVehicleSchema.parse(JSON.parse(rawText));
      note = body.note.trim();
      offboardedAt = parseOptionalDateInput(body.offboardedAt) ?? offboardedAt;
    }

    const existing = await withPrismaRetry(() =>
      prisma.vehicle.findFirst({ where: { id, tenantId } })
    );
    if (!existing) {
      throw new ApiError(404, "Vehicle not found");
    }

    await withPrismaRetry(() =>
      prisma.vehicle.update({
        where: { id },
        data: {
          isActive: false,
          status: "OUT_OF_SERVICE",
          statusReason: note,
          statusStartAt: offboardedAt,
          offboardedAt,
        },
      })
    );

    await appendVehicleStatusHistory({
      tenantId,
      vehicleId: id,
      status: "OUT_OF_SERVICE",
      note,
      startedAt: offboardedAt ?? new Date(),
      createdById: session.user.id,
    });

    return jsonOk({ id, deactivated: true });
  } catch (error) {
    return handleApiError(error);
  }
}
