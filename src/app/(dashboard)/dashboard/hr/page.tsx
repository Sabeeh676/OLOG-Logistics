import { HrModule } from "@/components/hr/hr-module";
import { enforceRouteAccess } from "@/lib/auth/guards";
import { formatFullName } from "@/lib/employees/types";
import {
  ensureDefaultOnboardingRequirements,
  listOnboardingRequirements,
  listTeamOnboardingSummaries,
} from "@/lib/hr/onboarding";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { reconcileEmployeeDocumentReviews } from "@/lib/hr/reconcile-document-reviews";
import { prisma } from "@/lib/prisma";

export default async function HrPage() {
  const session = await enforceRouteAccess("/dashboard/hr");
  const tenantId = session.user.tenantId;

  if (!tenantId) {
    return null;
  }

  await ensureTenantExists(tenantId);
  await reconcileEmployeeDocumentReviews(tenantId);

  const canManage = session.user.role === "COMPANY_ADMIN";

  const [requirements, team, employees] = await Promise.all([
    listOnboardingRequirements(tenantId, false),
    listTeamOnboardingSummaries(tenantId),
    prisma.employee.findMany({
      where: { tenantId, isActive: true },
      select: { id: true, firstName: true, lastName: true },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    }),
  ]);

  if (requirements.length === 0 && canManage) {
    await ensureDefaultOnboardingRequirements(tenantId);
  }

  const refreshedRequirements =
    requirements.length === 0 && canManage
      ? await listOnboardingRequirements(tenantId, false)
      : requirements;

  return (
    <HrModule
      initialRequirements={refreshedRequirements}
      initialTeam={team}
      employees={employees.map((row) => ({
        id: row.id,
        label: formatFullName(row.firstName, row.lastName),
      }))}
      canManage={canManage}
    />
  );
}
