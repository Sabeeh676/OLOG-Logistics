import { EmployeesModule } from "@/components/employees/employees-module";
import { enrichSessionUser } from "@/lib/auth/dispatcher-auth";
import { getSessionFromCookies } from "@/lib/auth/session";
import { listTenantEmployeesForDisplay } from "@/lib/employees/list-employees";
import { hasPermission } from "@/lib/security/permissions";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { redirect } from "next/navigation";

export default async function EmployeesPage() {
  const session = await getSessionFromCookies();

  if (!session) {
    redirect("/login");
  }

  const user = await enrichSessionUser(session.user);
  const canView = user.permissions
    ? hasPermission(user.permissions, "employees.view")
    : user.role === "COMPANY_ADMIN" || user.role === "SUPERVISOR";

  if (!canView) {
    redirect("/dashboard");
  }

  const canManage = user.permissions
    ? hasPermission(user.permissions, "employees.manage")
    : user.role === "COMPANY_ADMIN";

  const tenantId = user.tenantId;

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

  const employees = await listTenantEmployeesForDisplay(tenantId);

  return (
    <EmployeesModule
      initialEmployees={employees}
      canManage={canManage}
      tenantName={user.tenantName}
    />
  );
}
