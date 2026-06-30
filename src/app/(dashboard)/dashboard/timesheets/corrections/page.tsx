import { CorrectionsAdminModule } from "@/components/timesheets/corrections-admin-module";
import { enforceRouteAccess } from "@/lib/auth/guards";
import { listTimecardCorrections } from "@/lib/attendance/corrections";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";

export default async function TimesheetCorrectionsPage() {
  const session = await enforceRouteAccess("/dashboard/timesheets/corrections");
  const tenantId = session.user.tenantId;

  if (!tenantId) {
    return null;
  }

  await ensureTenantExists(tenantId);

  const corrections = await listTimecardCorrections(tenantId, {
    status: "PENDING",
  });

  return <CorrectionsAdminModule initialCorrections={corrections} />;
}
