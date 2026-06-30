import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiRoles } from "@/lib/auth/api-auth";
import { HR_WRITE_ROLES } from "@/lib/hr/auth";
import { updateOnboardingRequirement } from "@/lib/hr/onboarding";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { updateOnboardingRequirementSchema } from "@/lib/validations/hr";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function PATCH(request: Request, context: RouteContext) {
  try {
    await requireApiRoles(HR_WRITE_ROLES);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const { id } = await context.params;

    const body = updateOnboardingRequirementSchema.parse(await request.json());
    const requirement = await updateOnboardingRequirement(tenantId, id, body);

    return jsonOk(requirement);
  } catch (error) {
    return handleApiError(error);
  }
}
