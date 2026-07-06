import { handleApiError } from "@/lib/api/errors";
import { requireHrReadAccess } from "@/lib/security/api-access";
import { jsonOk } from "@/lib/api/response";
import { listEmployeeOnboardingItems } from "@/lib/hr/onboarding";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { prisma } from "@/lib/prisma";

type RouteContext = {
  params: Promise<{ employeeId: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  try {
    await requireHrReadAccess();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const { employeeId } = await context.params;

    const employee = await prisma.employee.findFirst({
      where: { id: employeeId, tenantId },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        onboardingStatus: true,
        onboardingCompletedAt: true,
      },
    });

    if (!employee) {
      return handleApiError(new Error("Employee not found."));
    }

    const items = await listEmployeeOnboardingItems(tenantId, employeeId);

    return jsonOk({
      employeeId: employee.id,
      firstName: employee.firstName,
      lastName: employee.lastName,
      onboardingStatus: employee.onboardingStatus,
      onboardingCompletedAt: employee.onboardingCompletedAt?.toISOString() ?? null,
      items,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
