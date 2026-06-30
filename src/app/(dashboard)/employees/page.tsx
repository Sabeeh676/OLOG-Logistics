import { EmployeesModule } from "@/components/employees/employees-module";
import { enforceRoles } from "@/lib/auth/guards";
import { serializeEmployee } from "@/lib/employees/types";
import { employeeActiveRoutesInclude } from "@/lib/employees/queries";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { prisma } from "@/lib/prisma";

export default async function EmployeesPage() {
  const session = await enforceRoles(["COMPANY_ADMIN", "SUPERVISOR"]);
  const canManage = session.user.role === "COMPANY_ADMIN";
  const tenantId = session.user.tenantId;

  if (!tenantId) {
    return (
      <div className="rounded-xl border border-border bg-white p-8 shadow-sm">
        <h2 className="text-xl font-bold text-navy">Employee Management</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Select a tenant context to manage employees. System administrators must
          operate within a company tenant for workforce records.
        </p>
      </div>
    );
  }

  await ensureTenantExists(tenantId);

  const employees = await prisma.employee.findMany({
    where: { tenantId },
    include: employeeActiveRoutesInclude,
    orderBy: [{ isActive: "desc" }, { lastName: "asc" }],
  });

  return (
    <EmployeesModule
      initialEmployees={employees.map(serializeEmployee)}
      canManage={canManage}
      tenantName={session.user.tenantName}
    />
  );
}
