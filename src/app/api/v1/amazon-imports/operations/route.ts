import { handleApiError } from "@/lib/api/errors";
import { handleOptionsRequest } from "@/lib/api/handle-options";
import { jsonOk } from "@/lib/api/response";
import { requireApiRoles } from "@/lib/auth/api-auth";
import { loadAmazonOperations } from "@/lib/amazon-imports/operations-service";
import { ensureAmazonImportSchema } from "@/lib/db/ensure-amazon-import-schema";
import { resolveTenantId } from "@/lib/tenant/context";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";

export async function OPTIONS(request: Request) {
  return handleOptionsRequest(request);
}

export async function GET() {
  try {
    await requireApiRoles(["COMPANY_ADMIN", "SUPERVISOR"]);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    await ensureAmazonImportSchema();
    const operations = await loadAmazonOperations(tenantId);
    return jsonOk(operations);
  } catch (error) {
    return handleApiError(error);
  }
}
