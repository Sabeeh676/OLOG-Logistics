import { handleApiError } from "@/lib/api/errors";
import { requireLeaveApproveAccess } from "@/lib/security/api-access";
import { jsonOk } from "@/lib/api/response";
import { listLeaveRequests } from "@/lib/leave/service";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { listLeaveQuerySchema } from "@/lib/validations/leave";

export async function GET(request: Request) {
  try {
    await requireLeaveApproveAccess();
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
