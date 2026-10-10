import { handleApiError, ApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { handleOptionsRequest } from "@/lib/api/handle-options";
import { requireApiSession } from "@/lib/auth/api-auth";
import { enrichSessionUser } from "@/lib/auth/dispatcher-auth";
import { getLatestAmazonPerformanceSnapshot } from "@/lib/amazon-performance/service";
import { ensureAmazonPerformanceSchema } from "@/lib/db/ensure-amazon-performance-schema";
import { resolveTenantId } from "@/lib/tenant/context";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";

export async function OPTIONS(request: Request) {
  return handleOptionsRequest(request);
}

export async function GET() {
  try {
    const session = await requireApiSession();
    const user = await enrichSessionUser(session.user);
    if (!user.employeeId && user.role === "EMPLOYEE") {
      throw new ApiError(403, "No employee record is linked to this account.");
    }

    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    await ensureAmazonPerformanceSchema();

    const latest = await getLatestAmazonPerformanceSnapshot(tenantId);
    return jsonOk({ latest });
  } catch (error) {
    return handleApiError(error);
  }
}
