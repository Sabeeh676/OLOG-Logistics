import { handleApiError, ApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiSession } from "@/lib/auth/api-auth";
import { enrichSessionUser } from "@/lib/auth/dispatcher-auth";
import { runBulkVehicleImport } from "@/lib/vehicles/bulk-import";
import { resolveTenantId } from "@/lib/tenant/context";
import { requirePermission } from "@/lib/security/require-permission";
import { bulkVehicleImportSchema } from "@/lib/validations/vehicle-import";

/**
 * Receives parsed CSV rows from the client and bulk-inserts vehicles via Prisma createMany.
 * Expected row fields: Make, Model, Year, License Plate, Insurance Expiration
 */
export async function POST(request: Request) {
  try {
    const session = await requireApiSession();
    const user = await enrichSessionUser(session.user);
    await requirePermission("vehicles.manage", user);
    const tenantId = await resolveTenantId();
    const body = bulkVehicleImportSchema.parse(await request.json());

    if (body.rows.length === 0) {
      throw new ApiError(400, "No vehicle rows provided.");
    }

    const result = await runBulkVehicleImport(tenantId, body.rows, body.fileName);

    if (result.validRows === 0 && result.parseErrors.length > 0) {
      throw new ApiError(400, "All rows failed validation.", result.parseErrors);
    }

    return jsonOk(result);
  } catch (error) {
    return handleApiError(error);
  }
}
