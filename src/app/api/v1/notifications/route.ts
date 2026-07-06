import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireNotificationsAccess } from "@/lib/security/api-access";
import { getUnifiedNotificationFeed } from "@/lib/notifications/feed";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";

export async function GET() {
  try {
    const user = await requireNotificationsAccess();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const feed = await getUnifiedNotificationFeed({
      tenantId,
      userId: user.id,
      role: user.role,
    });

    return jsonOk(feed);
  } catch (error) {
    return handleApiError(error);
  }
}
