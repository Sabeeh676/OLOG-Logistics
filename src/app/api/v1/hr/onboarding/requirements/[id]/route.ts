import { handleApiError } from "@/lib/api/errors";
import { requireHrWriteAccess } from "@/lib/security/api-access";
import { jsonOk } from "@/lib/api/response";
import { updateOnboardingRequirement } from "@/lib/hr/onboarding";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { updateOnboardingRequirementSchema } from "@/lib/validations/hr";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function PATCH(request: Request, context: RouteContext) {
  try {
    await requireHrWriteAccess();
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
