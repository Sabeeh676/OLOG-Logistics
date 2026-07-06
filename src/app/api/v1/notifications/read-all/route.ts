import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireNotificationsAccess } from "@/lib/security/api-access";
import { markAllCompositeNotificationsRead } from "@/lib/notifications/feed";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";

export async function POST() {
  try {
    const user = await requireNotificationsAccess();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const marked = await markAllCompositeNotificationsRead({
      tenantId,
      userId: user.id,
      role: user.role,
    });

    return jsonOk({ marked });
  } catch (error) {
    return handleApiError(error);
  }
}
