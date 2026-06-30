import { TimesheetsAdminModule } from "@/components/timesheets/timesheets-admin-module";
import { enforceRouteAccess } from "@/lib/auth/guards";
import { listTeamTimesheets } from "@/lib/timesheets/service";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";

export default async function TimesheetsPage() {
  const session = await enforceRouteAccess("/dashboard/timesheets");
  const tenantId = session.user.tenantId;

  if (!tenantId) {
    return null;
  }

  await ensureTenantExists(tenantId);

  const timesheets = await listTeamTimesheets(tenantId, {
    status: "SUBMITTED",
  });

  return <TimesheetsAdminModule initialTimesheets={timesheets} />;
}
