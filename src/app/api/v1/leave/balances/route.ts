import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiRoles, requireApiSession } from "@/lib/auth/api-auth";
import { LEAVE_SUBMIT_ROLES } from "@/lib/leave/auth";
import { ensureLeaveBalances } from "@/lib/leave/balances";
import { requireEmployeeForSession } from "@/lib/employees/resolve-employee";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { handleOptionsRequest } from "@/lib/api/handle-options";

export async function OPTIONS(request: Request) {
  return handleOptionsRequest(request);
}

/** Mobile §16 alias for employee leave balances. */
export async function GET(request: Request) {
  try {
    await requireApiRoles(LEAVE_SUBMIT_ROLES);
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const employee = await requireEmployeeForSession(tenantId, session.user);
    const balances = await ensureLeaveBalances(tenantId, employee.id);

    return jsonOk({ balances });
  } catch (error) {
    return handleApiError(error);
  }
}
