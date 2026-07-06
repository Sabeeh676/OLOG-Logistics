import QRCode from "qrcode";
import { handleApiError, ApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiSession } from "@/lib/auth/api-auth";
import { enrichSessionUser } from "@/lib/auth/dispatcher-auth";
import { buildVehicleQrPayload } from "@/lib/vehicles/scan";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { prisma } from "@/lib/prisma";
import { resolveTenantId } from "@/lib/tenant/context";
import { requireAnyPermission } from "@/lib/security/require-permission";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  try {
    const session = await requireApiSession();
    const user = await enrichSessionUser(session.user);
    await requireAnyPermission(["field.inspections", "vehicles.view", "vehicles.manage"], user);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const { id } = await context.params;

    const vehicle = await prisma.vehicle.findFirst({
      where: { id, tenantId },
    });

    if (!vehicle) {
      throw new ApiError(404, "Vehicle not found");
    }

    const payload = buildVehicleQrPayload(vehicle.id);
    const dataUrl = await QRCode.toDataURL(payload, { margin: 2, width: 280 });

    return jsonOk({
      vehicleId: vehicle.id,
      unitNumber: vehicle.unitNumber,
      payload,
      dataUrl,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
