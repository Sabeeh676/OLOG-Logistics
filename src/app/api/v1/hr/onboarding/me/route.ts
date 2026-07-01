import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiRoles, requireApiSession } from "@/lib/auth/api-auth";
import { ONBOARDING_SELF_ROLES } from "@/lib/hr/auth";
import { listEmployeeOnboardingItems, ensureDefaultOnboardingRequirements } from "@/lib/hr/onboarding";
import { requireEmployeeForSession } from "@/lib/employees/resolve-employee";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    await requireApiRoles(ONBOARDING_SELF_ROLES);
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    await ensureDefaultOnboardingRequirements(tenantId);

    const employee = await requireEmployeeForSession(tenantId, session.user);
    const profile = await prisma.employee.findFirstOrThrow({
      where: { id: employee.id, tenantId },
      select: {
        id: true,
        onboardingStatus: true,
        onboardingCompletedAt: true,
      },
    });
    const items = await listEmployeeOnboardingItems(tenantId, employee.id);

    return jsonOk({
      employeeId: profile.id,
      onboardingStatus: profile.onboardingStatus,
      onboardingCompletedAt: profile.onboardingCompletedAt?.toISOString() ?? null,
      items,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
