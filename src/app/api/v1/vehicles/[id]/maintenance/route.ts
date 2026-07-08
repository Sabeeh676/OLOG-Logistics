import { z } from "zod";
import { handleApiError, ApiError } from "@/lib/api/errors";
import { jsonCreated, jsonOk } from "@/lib/api/response";
import { requireApiSession } from "@/lib/auth/api-auth";
import { requireEmployeeForSession } from "@/lib/employees/resolve-employee";
import { getProfileScheduleItems } from "@/lib/fleet/catalog";
import { getVehicleMaintenanceSummary } from "@/lib/fleet/maintenance-service";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { prisma } from "@/lib/prisma";
import { resolveTenantId, withTenant } from "@/lib/tenant/context";
import { requirePermission } from "@/lib/security/require-permission";

type RouteContext = { params: Promise<{ id: string }> };

const completeMaintenanceSchema = z.object({
  serviceKey: z.string().min(1).max(100),
  completedMileage: z.number().int().min(0),
  notes: z.string().max(2000).optional(),
});

export async function GET(_request: Request, context: RouteContext) {
  try {
    await requirePermission("vehicles.view");
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const { id } = await context.params;

    const summary = await getVehicleMaintenanceSummary(tenantId, id);
    if (!summary) {
      throw new ApiError(404, "Vehicle not found.");
    }

    return jsonOk(summary);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request, context: RouteContext) {
  try {
    await requirePermission("vehicles.manage");
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const { id } = await context.params;
    const body = completeMaintenanceSchema.parse(await request.json());

    const vehicle = await prisma.vehicle.findFirst({
      where: { id, tenantId, isActive: true },
      select: {
        id: true,
        currentMileage: true,
        baselineMileage: true,
        maintenanceProfileId: true,
      },
    });

    if (!vehicle) {
      throw new ApiError(404, "Vehicle not found.");
    }

    if (vehicle.baselineMileage == null) {
      throw new ApiError(400, "Record a new vehicle intake before completing maintenance.");
    }

    if (!vehicle.maintenanceProfileId) {
      throw new ApiError(400, "Assign a maintenance profile to this vehicle first.");
    }

    const scheduleItems = await getProfileScheduleItems(tenantId, vehicle.maintenanceProfileId);
    const scheduleItem = scheduleItems.find((item) => item.serviceKey === body.serviceKey);

    if (!scheduleItem) {
      throw new ApiError(400, "This service is not part of the vehicle maintenance profile.");
    }

    const employee = await requireEmployeeForSession(tenantId, session.user);

    await prisma.vehicleMaintenanceCompletion.create({
      data: withTenant(tenantId, {
        vehicleId: vehicle.id,
        serviceKey: scheduleItem.serviceKey,
        serviceName: scheduleItem.serviceName,
        completedMileage: body.completedMileage,
        completedById: employee.id,
        notes: body.notes?.trim() || null,
      }),
    });

    if (vehicle.currentMileage == null || body.completedMileage > vehicle.currentMileage) {
      await prisma.vehicle.update({
        where: { id: vehicle.id },
        data: {
          currentMileage: body.completedMileage,
          lastMileageAt: new Date(),
        },
      });
    }

    const summary = await getVehicleMaintenanceSummary(tenantId, id);
    return jsonCreated(summary);
  } catch (error) {
    return handleApiError(error);
  }
}
