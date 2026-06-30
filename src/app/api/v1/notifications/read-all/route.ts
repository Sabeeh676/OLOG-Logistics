import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiSession } from "@/lib/auth/api-auth";
import { markAllCompositeNotificationsRead } from "@/lib/notifications/feed";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";

export async function POST() {
  try {
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const marked = await markAllCompositeNotificationsRead({
      tenantId,
      userId: session.user.id,
      role: session.user.role,
    });

    return jsonOk({ marked });
  } catch (error) {
    return handleApiError(error);
  }
}
