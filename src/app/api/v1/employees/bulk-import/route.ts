import { handleApiError, ApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiSession } from "@/lib/auth/api-auth";
import { enrichSessionUser } from "@/lib/auth/dispatcher-auth";
import { runBulkEmployeeImport } from "@/lib/employees/bulk-import";
import { resolveTenantId } from "@/lib/tenant/context";
import { requirePermission } from "@/lib/security/require-permission";
import { bulkEmployeeImportSchema } from "@/lib/validations/employee-import";

/**
 * Receives parsed CSV rows from the client and bulk-inserts employees via Prisma createMany.
 * Expected row fields: Name, Email, Role, License, Expiration
 */
export async function POST(request: Request) {
  try {
    const session = await requireApiSession();
    const user = await enrichSessionUser(session.user);
    await requirePermission("employees.manage", user);
    const tenantId = await resolveTenantId();
    const body = bulkEmployeeImportSchema.parse(await request.json());

    if (body.rows.length === 0) {
      throw new ApiError(400, "No employee rows provided.");
    }

    const result = await runBulkEmployeeImport(tenantId, body.rows, body.fileName);

    if (result.validRows === 0 && result.parseErrors.length > 0) {
      throw new ApiError(400, "All rows failed validation.", result.parseErrors);
    }

    return jsonOk(result);
  } catch (error) {
    return handleApiError(error);
  }
}
