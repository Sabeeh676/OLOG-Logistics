import { handleApiError, ApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { prisma } from "@/lib/prisma";
import { resolveTenantId } from "@/lib/tenant/context";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  try {
    const tenantId = await resolveTenantId();
    const { id } = await context.params;

    const inspection = await prisma.vehicleInspection.findFirst({
      where: { id, tenantId },
      include: { employee: true, vehicle: true },
    });

    if (!inspection) {
      throw new ApiError(404, "Vehicle inspection not found");
    }

    return jsonOk(inspection);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(_request: Request, context: RouteContext) {
  try {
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
