import { handleApiError, ApiError } from "@/lib/api/errors";
import {
  requireInspectionReadAccess,
  requireVehiclesManageAccess,
} from "@/lib/security/api-access";
import { requireApiSession } from "@/lib/auth/api-auth";
import { jsonOk } from "@/lib/api/response";
import { requireEmployeeForSession } from "@/lib/employees/resolve-employee";
import { sessionHasPermission } from "@/lib/security/require-permission";
import { prisma } from "@/lib/prisma";
import { resolveTenantId } from "@/lib/tenant/context";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  try {
    await requireInspectionReadAccess();
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    const { id } = await context.params;

    const inspection = await prisma.vehicleInspection.findFirst({
      where: { id, tenantId },
      include: { employee: true, vehicle: true },
    });

    if (!inspection) {
      throw new ApiError(404, "Vehicle inspection not found");
    }

    const isManager = await sessionHasPermission(session.user, "vehicles.view");

    if (!isManager) {
      const employee = await requireEmployeeForSession(tenantId, session.user);
      if (inspection.employeeId !== employee.id) {
        throw new ApiError(403, "You can only view your own inspections.");
      }
    }

    return jsonOk(inspection);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(_request: Request, context: RouteContext) {
  try {
    await requireVehiclesManageAccess();
    const tenantId = await resolveTenantId();
    const { id } = await context.params;

    const existing = await prisma.vehicleInspection.findFirst({
      where: { id, tenantId },
    });

    if (!existing) {
      throw new ApiError(404, "Vehicle inspection not found");
    }

    const inspection = await prisma.vehicleInspection.update({
      where: { id },
      data: {
        status: "REVIEWED",
        reviewedAt: new Date(),
      },
    });

    return jsonOk(inspection);
  } catch (error) {
    return handleApiError(error);
  }
}
