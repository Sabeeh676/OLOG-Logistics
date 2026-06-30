import { redirect } from "next/navigation";
import { LeaveModule } from "@/components/leave/leave-module";
import { enforceRouteAccess } from "@/lib/auth/guards";
import { formatFullName } from "@/lib/employees/types";
import { requireEmployeeForSession } from "@/lib/employees/resolve-employee";
import { listLeaveRequests } from "@/lib/leave/service";
import { ensureLeaveBalances } from "@/lib/leave/balances";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";

export default async function LeavePage() {
  const session = await enforceRouteAccess("/dashboard/leave");
  const tenantId = session.user.tenantId;

  if (!tenantId) {
    redirect("/dashboard");
  }

  await ensureTenantExists(tenantId);

  const employee = await requireEmployeeForSession(tenantId, session.user);
  const requests = await listLeaveRequests(tenantId, {
    employeeId: employee.id,
  });
  const balances = await ensureLeaveBalances(tenantId, employee.id);

  return (
    <LeaveModule
      initialRequests={requests}
      initialBalances={balances}
      employeeName={formatFullName(employee.firstName, employee.lastName)}
    />
  );
}
