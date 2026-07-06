import { handleApiError } from "@/lib/api/errors";
import { requireHrReadAccess, requireHrWriteAccess } from "@/lib/security/api-access";
import { jsonCreated, jsonOk } from "@/lib/api/response";
import {
  createOnboardingRequirement,
  ensureDefaultOnboardingRequirements,
  listOnboardingRequirements,
} from "@/lib/hr/onboarding";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { createOnboardingRequirementSchema } from "@/lib/validations/hr";

export async function GET() {
  try {
    await requireHrReadAccess();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const requirements = await listOnboardingRequirements(tenantId, false);
    return jsonOk(requirements);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireHrWriteAccess();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const body = createOnboardingRequirementSchema.parse(await request.json());
    const requirement = await createOnboardingRequirement(tenantId, body);

    return jsonCreated(requirement);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT() {
  try {
    await requireHrWriteAccess();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const requirements = await ensureDefaultOnboardingRequirements(tenantId);
    return jsonOk(requirements);
  } catch (error) {
    return handleApiError(error);
  }
}
