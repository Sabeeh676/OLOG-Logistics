import { ApiError, handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiSession } from "@/lib/auth/api-auth";
import { markCompositeNotificationRead } from "@/lib/notifications/feed";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: RouteContext) {
  try {
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const { id } = await context.params;

    await markCompositeNotificationRead({
      tenantId,
      userId: session.user.id,
      role: session.user.role,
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
