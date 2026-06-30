import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiSession } from "@/lib/auth/api-auth";
import { getUnifiedNotificationFeed } from "@/lib/notifications/feed";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";

export async function GET() {
  try {
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const feed = await getUnifiedNotificationFeed({
      tenantId,
      userId: session.user.id,
      role: session.user.role,
    });

    return jsonOk(feed);
  } catch (error) {
    return handleApiError(error);
  }
}
