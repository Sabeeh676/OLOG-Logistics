import { RoleDashboard } from "@/components/dashboard/role-dashboard";
import { loadStationCards } from "@/lib/amazon-imports/station-board";
import { ensureAmazonImportSchema } from "@/lib/db/ensure-amazon-import-schema";
import { ensureAmazonPerformanceSchema } from "@/lib/db/ensure-amazon-performance-schema";
import {
  getDashboardStats,
  getOperationsDashboardDetails,
  getOperationsDashboardMetrics,
  resolveTeamEmployeeIds,
} from "@/lib/dashboard/metrics";
import { getSessionFromCookies } from "@/lib/auth/session";
import { resolveEmployeeForSession } from "@/lib/employees/resolve-employee";
import { isOnboardingIncomplete } from "@/lib/hr/onboarding-status";
import { prisma, withPrismaRetry } from "@/lib/prisma";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";

export default async function DashboardPage() {
  const session = await getSessionFromCookies();
  const user = session!.user;

  return withPrismaRetry(async () => {
    if (user.tenantId) {
      await ensureTenantExists(user.tenantId);
    }

    const employee =
      user.tenantId && ["EMPLOYEE", "SUPERVISOR"].includes(user.role)
        ? await resolveEmployeeForSession(user.tenantId, user)
        : null;

    const onboardingAlert =
      employee && user.tenantId
        ? await prisma.employee.findFirst({
            where: { id: employee.id, tenantId: user.tenantId },
            select: {
              onboardingStatus: true,
              onboardingItems: {
                where: { requirement: { isActive: true, isRequired: true } },
                select: { status: true },
              },
            },
          })
        : null;

    const stats = await getDashboardStats(user.role, {
      tenantId: user.tenantId,
      userId: user.id,
      employeeId: employee?.id ?? null,
    });

    const operationsScope =
      user.tenantId && user.role === "SUPERVISOR"
        ? await resolveTeamEmployeeIds(user.tenantId, user.id)
        : undefined;

    const isOperationsRole =
      user.role === "COMPANY_ADMIN" || user.role === "SUPERVISOR";

    const [operationsDetails, operationsMetrics, stationCards] =
      user.tenantId && isOperationsRole
        ? await Promise.all([
            getOperationsDashboardDetails(user.tenantId, {
              scopeEmployeeIds: operationsScope,
            }),
            getOperationsDashboardMetrics(user.tenantId, {
              scopeEmployeeIds: operationsScope,
            }),
            ensureAmazonImportSchema()
              .then(() => ensureAmazonPerformanceSchema())
              .then(() => loadStationCards(user.tenantId!)),
          ])
        : [null, null, null];

    const incompleteOnboarding =
      onboardingAlert && isOnboardingIncomplete(onboardingAlert.onboardingStatus)
        ? {
            status: onboardingAlert.onboardingStatus,
            completedCount: onboardingAlert.onboardingItems.filter((item) =>
              ["COMPLETED", "WAIVED"].includes(item.status)
            ).length,
            requiredCount: onboardingAlert.onboardingItems.length,
          }
        : null;

    return (
      <RoleDashboard
        user={user}
        stats={stats}
        onboardingAlert={incompleteOnboarding}
        operationsDetails={operationsDetails}
        operationsMetrics={
          operationsMetrics
            ? {
                employeesOnDuty: operationsMetrics.employeesOnDuty,
                lateArrivalsToday: operationsMetrics.lateArrivalsToday,
                openShifts: operationsMetrics.openShifts,
                pendingLeaveRequests: operationsMetrics.pendingLeaveRequests,
              }
            : null
        }
        stationCards={stationCards}
      />
    );
  });
}
