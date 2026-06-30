import { LeaveApprovalsModule } from "@/components/leave/leave-approvals-module";
import { enforceRouteAccess } from "@/lib/auth/guards";
import { listLeaveRequests } from "@/lib/leave/service";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";

export default async function LeaveApprovalsPage() {
  const session = await enforceRouteAccess("/dashboard/leave/approvals");
  const tenantId = session.user.tenantId;

  if (!tenantId) {
    return null;
  }

  await ensureTenantExists(tenantId);

  const requests = await listLeaveRequests(tenantId, {
    status: "PENDING",
  });

  return <LeaveApprovalsModule initialRequests={requests} />;
}
