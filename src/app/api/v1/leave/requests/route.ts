import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiRoles } from "@/lib/auth/api-auth";
import { LEAVE_APPROVE_ROLES } from "@/lib/leave/auth";
import { listLeaveRequests } from "@/lib/leave/service";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { listLeaveQuerySchema } from "@/lib/validations/leave";

export async function GET(request: Request) {
  try {
    await requireApiRoles(LEAVE_APPROVE_ROLES);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const { searchParams } = new URL(request.url);
    const query = listLeaveQuerySchema.parse({
      status: searchParams.get("status") ?? undefined,
    });

    const requests = await listLeaveRequests(tenantId, {
      status: query.status,
    });

    return jsonOk({ requests });
  } catch (error) {
    return handleApiError(error);
  }
}
