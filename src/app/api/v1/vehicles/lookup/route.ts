import { handleApiError, ApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiSession } from "@/lib/auth/api-auth";
import { enrichSessionUser } from "@/lib/auth/dispatcher-auth";
import { lookupVehicleByScan } from "@/lib/vehicles/lookup-vehicle";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { requireAnyPermission } from "@/lib/security/require-permission";
import { vehicleLookupSchema } from "@/lib/validations/vehicles";

export async function GET(request: Request) {
  try {
    const session = await requireApiSession();
    const user = await enrichSessionUser(session.user);
    await requireAnyPermission(["field.inspections", "vehicles.view"], user);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const { searchParams } = new URL(request.url);
    const { q } = vehicleLookupSchema.parse({
      q: searchParams.get("q") ?? "",
    });

    const vehicle = await lookupVehicleByScan(tenantId, q, { activeOnly: true });
    if (!vehicle) {
      throw new ApiError(404, "No vehicle found for that QR code or VIN.");
    }

    return jsonOk({
      id: vehicle.id,
      unitNumber: vehicle.unitNumber,
      licensePlate: vehicle.licensePlate,
      make: vehicle.make,
      model: vehicle.model,
      vin: vehicle.vin,
      isActive: vehicle.isActive,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
