import { handleApiError, ApiError } from "@/lib/api/errors";
import { jsonCreated, jsonOk } from "@/lib/api/response";
import { requireApiSession } from "@/lib/auth/api-auth";
import { requireAnyPermission, requirePermission, sessionHasPermission } from "@/lib/security/require-permission";
import { requireEmployeeForSession } from "@/lib/employees/resolve-employee";
import {
  assertInspectionMileage,
  assertMileageNotRollingBack,
  buildVehicleMileageUpdate,
} from "@/lib/fleet/mileage";
import {
  hasCriticalInspectionFailure,
  isSafetyCriticalInspectionFailure,
  serializeInspection,
} from "@/lib/inspections/types";
import { DEFAULT_INSPECTION_CHECKLIST } from "@/lib/inspections/checklist";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { prisma } from "@/lib/prisma";
import { resolveTenantId, withTenant } from "@/lib/tenant/context";
import { submitInspectionSchema } from "@/lib/validations/inspections";
import { saveInspectionPhoto } from "@/lib/storage/inspection-photos";
import type { SubmitInspectionInput } from "@/lib/validations/inspections";

const inspectionInclude = {
  vehicle: {
    select: { id: true, unitNumber: true, licensePlate: true },
  },
  employee: {
    select: { firstName: true, lastName: true },
  },
} as const;

function pickChecklistFromBody(body: SubmitInspectionInput) {
  return {
    tiresOk: body.tiresOk ?? true,
    lightsOk: body.lightsOk ?? true,
    signalsOk: body.signalsOk ?? true,
    seatbeltOk: body.seatbeltOk ?? true,
    fluidsOk: body.fluidsOk ?? true,
    wipersOk: body.wipersOk ?? true,
    mirrorsOk: body.mirrorsOk ?? true,
    windshieldOk: body.windshieldOk ?? true,
    rearCameraOk: body.rearCameraOk ?? true,
    doorsOk: body.doorsOk ?? true,
  };
}

export async function GET(request: Request) {
  try {
    await requireAnyPermission(["field.inspections", "vehicles.view"]);
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const { searchParams } = new URL(request.url);
    const mine = searchParams.get("mine") === "true";

    let employeeId: string | undefined;
    const canViewTeam = await sessionHasPermission(session.user, "vehicles.view");
    if (mine || !canViewTeam) {
      const employee = await requireEmployeeForSession(tenantId, session.user);
      employeeId = employee.id;
    }

    const inspections = await prisma.vehicleInspection.findMany({
      where: {
        tenantId,
        ...(employeeId ? { employeeId } : {}),
      },
      include: inspectionInclude,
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
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const body = submitInspectionSchema.parse(await request.json());

    if (body.inspectionType === "NEW_VEHICLE") {
      await requirePermission("vehicles.manage");
    } else {
      await requirePermission("field.inspections");
    }

    const employee = await requireEmployeeForSession(tenantId, session.user);
    const mileage = assertInspectionMileage({
      inspectionType: body.inspectionType,
      mileage: body.mileage,
    });

    const vehicle = await prisma.vehicle.findFirst({
      where: { id: body.vehicleId, tenantId, isActive: true },
    });

    if (!vehicle) {
      throw new ApiError(404, "Vehicle not found for this company.");
    }

    if (mileage != null) {
      assertMileageNotRollingBack({
        vehicle,
        mileage,
        inspectionType: body.inspectionType,
      });
    }

    const checklist =
      body.inspectionType === "NEW_VEHICLE"
        ? { ...DEFAULT_INSPECTION_CHECKLIST, ...pickChecklistFromBody(body) }
        : pickChecklistFromBody(body);

    const criticalFailed =
      body.inspectionType === "NEW_VEHICLE"
        ? false
        : hasCriticalInspectionFailure({
            ...checklist,
            dashLightsOn: body.dashLightsOn,
          });
    const photoInputs = body.defectPhotos ?? [];
    const hasDefects =
      criticalFailed ||
      Boolean(body.defectNotes?.trim()) ||
      photoInputs.length > 0;
    const defectSeverity = criticalFailed ? "CRITICAL" : hasDefects ? "MEDIUM" : null;

    const recordedAt = new Date();

    const inspection = await prisma.$transaction(async (tx) => {
      const created = await tx.vehicleInspection.create({
        data: withTenant(tenantId, {
          employeeId: employee.id,
          vehicleId: body.vehicleId,
          inspectionType: body.inspectionType,
          tiresOk: checklist.tiresOk,
          brakesOk: body.brakesOk ?? true,
          lightsOk: checklist.lightsOk,
          mirrorsOk: checklist.mirrorsOk,
          windshieldOk: checklist.windshieldOk,
          fluidsOk: checklist.fluidsOk,
          signalsOk: checklist.signalsOk,
          seatbeltOk: checklist.seatbeltOk,
          wipersOk: checklist.wipersOk,
          rearCameraOk: checklist.rearCameraOk,
          doorsOk: checklist.doorsOk,
          fuelLevel: body.fuelLevel,
          mileage: body.mileage,
          dashLightsOn: body.dashLightsOn,
          dashLightsNotes: body.dashLightsNotes?.trim() || null,
          hasDefects,
          defectNotes: body.defectNotes,
          defectSeverity,
          status: criticalFailed ? "MAINTENANCE_REQUIRED" : "SUBMITTED",
        }),
        include: inspectionInclude,
      });

      if (mileage != null) {
        await tx.vehicle.update({
          where: { id: body.vehicleId },
          data: buildVehicleMileageUpdate({
            vehicle,
            mileage,
            inspectionType: body.inspectionType,
            recordedAt,
          }),
        });
      }

      if (criticalFailed) {
        const safetyCritical = isSafetyCriticalInspectionFailure(checklist);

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
