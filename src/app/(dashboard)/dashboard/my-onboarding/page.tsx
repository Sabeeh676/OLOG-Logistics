import { MyOnboardingModule } from "@/components/hr/my-onboarding-module";
import { enforceRouteAccess } from "@/lib/auth/guards";
import { formatFullName } from "@/lib/employees/types";
import { resolveEmployeeForSession } from "@/lib/employees/resolve-employee";
import { listEmployeeOnboardingItems, ensureDefaultOnboardingRequirements } from "@/lib/hr/onboarding";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { prisma } from "@/lib/prisma";

export default async function MyOnboardingPage() {
  const session = await enforceRouteAccess("/dashboard/my-onboarding");
  const tenantId = session.user.tenantId;

  if (!tenantId) {
    return null;
  }

  await ensureTenantExists(tenantId);

  await ensureDefaultOnboardingRequirements(tenantId);

  const employee = await resolveEmployeeForSession(tenantId, session.user);

  if (!employee) {
    return (
      <div className="rounded-xl border border-border bg-white p-6 text-sm text-muted-foreground">
        No employee profile is linked to your account. Contact your administrator.
      </div>
    );
  }

  const profile = await prisma.employee.findFirstOrThrow({
    where: { id: employee.id, tenantId },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      onboardingStatus: true,
      onboardingCompletedAt: true,
    },
  });

  const items = await listEmployeeOnboardingItems(tenantId, profile.id);

  return (
    <MyOnboardingModule
      employeeName={formatFullName(profile.firstName, profile.lastName)}
      initialData={{
        employeeId: profile.id,
        onboardingStatus: profile.onboardingStatus,
        onboardingCompletedAt: profile.onboardingCompletedAt?.toISOString() ?? null,
        items,
      }}
    />
  );
}
