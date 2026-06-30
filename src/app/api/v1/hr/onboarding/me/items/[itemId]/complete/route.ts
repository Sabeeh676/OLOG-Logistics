import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiRoles, requireApiSession } from "@/lib/auth/api-auth";
import { ONBOARDING_SELF_ROLES } from "@/lib/hr/auth";
import { completeOnboardingItem } from "@/lib/hr/onboarding";
import { requireEmployeeForSession } from "@/lib/employees/resolve-employee";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { completeOnboardingItemSchema } from "@/lib/validations/hr";

type RouteContext = {
  params: Promise<{ itemId: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  try {
    await requireApiRoles(ONBOARDING_SELF_ROLES);
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const { itemId } = await context.params;

    const employee = await requireEmployeeForSession(tenantId, session.user);
    const body = completeOnboardingItemSchema.parse(await request.json());

    const item = await completeOnboardingItem(tenantId, employee.id, itemId, body);
    return jsonOk(item);
  } catch (error) {
    return handleApiError(error);
  }
}
