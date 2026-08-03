import { ApiError, handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiSession } from "@/lib/auth/api-auth";
import { enrichSessionUser } from "@/lib/auth/dispatcher-auth";
import { ensureVehicleSchema } from "@/lib/db/ensure-vehicle-schema";
import { prisma, withPrismaRetry } from "@/lib/prisma";
import { requirePermission } from "@/lib/security/require-permission";
import { resolveTenantId } from "@/lib/tenant/context";
import { listVehicleStatusHistory } from "@/lib/vehicles/status-history";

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
        select: { id: true },
      })
    );

    if (!vehicle) {
      throw new ApiError(404, "Vehicle not found");
    }

    const history = await listVehicleStatusHistory(tenantId, id);
    return jsonOk(history);
  } catch (error) {
    return handleApiError(error);
  }
}
