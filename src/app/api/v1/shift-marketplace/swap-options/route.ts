import { handleApiError } from "@/lib/api/errors";
import { requireMarketplaceClaimAccess } from "@/lib/security/api-access";
import { requireApiSession } from "@/lib/auth/api-auth";
import { jsonOk } from "@/lib/api/response";
import { requireEmployeeForSession } from "@/lib/employees/resolve-employee";
import { getEmployeeSwapOptions } from "@/lib/shifts/swap-options";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { handleOptionsRequest } from "@/lib/api/handle-options";

export async function OPTIONS(request: Request) {
  return handleOptionsRequest(request);
}

/** Mobile — shifts available to swap and the employee's swap history. */
export async function GET() {
  try {
    await requireMarketplaceClaimAccess();
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const employee = await requireEmployeeForSession(tenantId, session.user);
    const options = await getEmployeeSwapOptions(tenantId, employee.id);

    return jsonOk(options);
  } catch (error) {
    return handleApiError(error);
  }
}
