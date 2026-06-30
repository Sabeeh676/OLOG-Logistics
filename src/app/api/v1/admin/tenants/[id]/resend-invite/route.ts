import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { resendTenantAdminInvite } from "@/lib/admin/tenant-invite";
import { requireApiRoles } from "@/lib/auth/api-auth";
import { resolvePublicAppUrl } from "@/lib/http/public-origin";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  try {
    await requireApiRoles(["SYSTEM_ADMIN"]);
    const { id } = await context.params;
    const result = await resendTenantAdminInvite(id, {
      appBaseUrl: resolvePublicAppUrl(request),
    });

    return jsonOk({
      ...result,
      message: `New activation link generated for ${result.adminEmail}.`,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
