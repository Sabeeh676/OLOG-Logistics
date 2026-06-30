import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { resendTenantAdminInvite } from "@/lib/admin/tenant-invite";
import { requireApiRoles } from "@/lib/auth/api-auth";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: RouteContext) {
  try {
    await requireApiRoles(["SYSTEM_ADMIN"]);
    const { id } = await context.params;
    const result = await resendTenantAdminInvite(id);

    return jsonOk({
      ...result,
      message: `New activation link generated for ${result.adminEmail}.`,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
