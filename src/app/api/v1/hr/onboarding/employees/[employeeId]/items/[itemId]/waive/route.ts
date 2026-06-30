import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiRoles, requireApiSession } from "@/lib/auth/api-auth";
import { HR_WRITE_ROLES } from "@/lib/hr/auth";
import { waiveOnboardingItem } from "@/lib/hr/onboarding";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { waiveOnboardingItemSchema } from "@/lib/validations/hr";

type RouteContext = {
  params: Promise<{ employeeId: string; itemId: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  try {
    await requireApiRoles(HR_WRITE_ROLES);
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const { employeeId, itemId } = await context.params;

    const body = waiveOnboardingItemSchema.parse(await request.json());
    const item = await waiveOnboardingItem(
      tenantId,
      employeeId,
      itemId,
      session.user.id,
      body.note
    );

    return jsonOk(item);
  } catch (error) {
    return handleApiError(error);
  }
}
