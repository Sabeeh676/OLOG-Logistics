import { handleApiError, ApiError } from "@/lib/api/errors";
import { jsonCreated, jsonOk } from "@/lib/api/response";
import { requireApiRoles, requireApiSession } from "@/lib/auth/api-auth";
import {
  INSPECTION_READ_ROLES,
  INSPECTION_WRITE_ROLES,
} from "@/lib/auth/inspection-auth";
import { requireEmployeeForSession } from "@/lib/employees/resolve-employee";
import {
  hasCriticalInspectionFailure,
  serializeInspection,
} from "@/lib/inspections/types";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { prisma } from "@/lib/prisma";
import { resolveTenantId, withTenant } from "@/lib/tenant/context";
import { submitInspectionSchema } from "@/lib/validations/inspections";
import { saveInspectionPhoto } from "@/lib/storage/inspection-photos";

export async function GET(request: Request) {
  try {
    await requireApiRoles(INSPECTION_READ_ROLES);
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const { searchParams } = new URL(request.url);
    const mine = searchParams.get("mine") === "true";

    let employeeId: string | undefined;
    if (mine || session.user.role === "EMPLOYEE") {
      const employee = await requireEmployeeForSession(tenantId, session.user);
      employeeId = employee.id;
    }

    const inspections = await prisma.vehicleInspection.findMany({
      where: {
        tenantId,
        ...(employeeId ? { employeeId } : {}),
      },
      include: {
        vehicle: {
          select: { id: true, unitNumber: true, licensePlate: true },
        },
      },
      orderBy: { submittedAt: "desc" },
      take: 50,
    });

    return jsonOk(inspections.map(serializeInspection));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireApiRoles(INSPECTION_WRITE_ROLES);
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const employee = await requireEmployeeForSession(tenantId, session.user);
    const body = submitInspectionSchema.parse(await request.json());

    const vehicle = await prisma.vehicle.findFirst({
      where: { id: body.vehicleId, tenantId, isActive: true },
    });

    if (!vehicle) {
      throw new ApiError(404, "Vehicle not found for this company.");
    }

    const criticalFailed = hasCriticalInspectionFailure(body);
    const photoInputs = body.defectPhotos ?? [];
    const hasDefects =
      criticalFailed ||
      Boolean(body.defectNotes?.trim()) ||
      photoInputs.length > 0;
    const defectSeverity = criticalFailed ? "CRITICAL" : hasDefects ? "MEDIUM" : null;

    const inspection = await prisma.$transaction(async (tx) => {
      const created = await tx.vehicleInspection.create({
        data: withTenant(tenantId, {
          employeeId: employee.id,
          vehicleId: body.vehicleId,
          inspectionType: body.inspectionType,
          tiresOk: body.tiresOk,
          brakesOk: body.brakesOk,
          lightsOk: body.lightsOk,
          fluidsOk: body.fluidsOk,
          fuelLevel: body.fuelLevel,
          mileage: body.mileage,
          hasDefects,
          defectNotes: body.defectNotes,
          defectSeverity,
          status: criticalFailed ? "MAINTENANCE_REQUIRED" : "SUBMITTED",
        }),
        include: {
          vehicle: {
            select: { id: true, unitNumber: true, licensePlate: true },
          },
        },
      });

      if (criticalFailed) {
        const safetyCritical =
          !body.brakesOk || !body.tiresOk || !body.lightsOk;

        await tx.vehicle.update({
          where: { id: body.vehicleId },
          data: {
            status: safetyCritical ? "OUT_OF_SERVICE" : "MAINTENANCE",
          },
        });
      }

      return created;
    });

    let defectPhotoUrls: string[] = [];
    if (photoInputs.length > 0) {
      defectPhotoUrls = await Promise.all(
        photoInputs.map((photo) =>
          saveInspectionPhoto(tenantId, inspection.id, photo)
        )
      );

      await prisma.vehicleInspection.update({
        where: { id: inspection.id },
        data: { defectPhotos: defectPhotoUrls },
      });
    }

    return jsonCreated(
      serializeInspection({
        ...inspection,
        defectPhotos: defectPhotoUrls,
      })
    );
  } catch (error) {
    return handleApiError(error);
  }
}
