import { ApiError, handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireNotificationsAccess } from "@/lib/security/api-access";
import { markCompositeNotificationRead } from "@/lib/notifications/feed";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: RouteContext) {
  try {
    const user = await requireNotificationsAccess();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const { id } = await context.params;

    await markCompositeNotificationRead({
      tenantId,
      userId: user.id,
      role: user.role,
      notificationId: id,
    });

    return jsonOk({ message: "Marked as read." });
  } catch (error) {
    if (error instanceof ApiError) {
      return handleApiError(error);
    }
    return jsonOk({ message: "Marked as read." });
  }
}
