import { handleApiError, ApiError } from "@/lib/api/errors";
import { requireInspectionReadAccess } from "@/lib/security/api-access";
import { requireApiSession } from "@/lib/auth/api-auth";
import { requireEmployeeForSession } from "@/lib/employees/resolve-employee";
import { sessionHasPermission } from "@/lib/security/require-permission";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { prisma } from "@/lib/prisma";
import { resolveTenantId } from "@/lib/tenant/context";
import { readInspectionPhoto } from "@/lib/storage/inspection-photos";

type RouteContext = {
  params: Promise<{ tenantId: string; inspectionId: string; filename: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  try {
    await requireInspectionReadAccess();
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const { tenantId: pathTenantId, inspectionId, filename } = await context.params;

    if (pathTenantId !== tenantId) {
      throw new ApiError(403, "Access denied.");
    }

    const inspection = await prisma.vehicleInspection.findFirst({
      where: { id: inspectionId, tenantId },
      select: { employeeId: true },
    });

    if (!inspection) {
      throw new ApiError(404, "Vehicle inspection not found.");
    }

    const isManager = await sessionHasPermission(session.user, "vehicles.view");

    if (!isManager) {
      const employee = await requireEmployeeForSession(tenantId, session.user);
      if (inspection.employeeId !== employee.id) {
        throw new ApiError(403, "You can only access photos for your own inspections.");
      }
    }

    const { buffer, contentType } = await readInspectionPhoto(
      tenantId,
      inspectionId,
      filename
    );

    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
