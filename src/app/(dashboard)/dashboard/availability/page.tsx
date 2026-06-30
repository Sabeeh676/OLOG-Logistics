import { AvailabilityModule } from "@/components/availability/availability-module";
import { enforceRouteAccess } from "@/lib/auth/guards";
import { listAvailability } from "@/lib/availability/service";
import { formatFullName } from "@/lib/employees/types";
import { resolveEmployeeForSession } from "@/lib/employees/resolve-employee";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { prisma } from "@/lib/prisma";

export default async function AvailabilityPage() {
  const session = await enforceRouteAccess("/dashboard/availability");
  const tenantId = session.user.tenantId;

  if (!tenantId) {
    return null;
  }

  await ensureTenantExists(tenantId);

  const canManageTeam = ["COMPANY_ADMIN", "SUPERVISOR"].includes(session.user.role);
  const employee = await resolveEmployeeForSession(tenantId, session.user);

  const [records, employees] = await Promise.all([
    listAvailability(
      tenantId,
      canManageTeam ? undefined : { employeeId: employee?.id }
    ),
    canManageTeam
      ? prisma.employee.findMany({
          where: { tenantId, isActive: true },
          select: { id: true, firstName: true, lastName: true },
          orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
        })
      : Promise.resolve([]),
  ]);

  return (
    <AvailabilityModule
      initialRecords={records}
      canManageTeam={canManageTeam}
      employees={employees.map((row) => ({
        id: row.id,
        label: formatFullName(row.firstName, row.lastName),
      }))}
      selfEmployeeId={employee?.id ?? null}
      employeeName={
        employee
          ? formatFullName(employee.firstName, employee.lastName)
          : session.user.name
      }
    />
  );
}
