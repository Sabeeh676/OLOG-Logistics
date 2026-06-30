import { GlobalAuditModule } from "@/components/admin/global-audit-module";
import { enforceRoles } from "@/lib/auth/guards";
import { listTenantsForSystemAdmin } from "@/lib/admin/tenants";

export default async function AdminAuditPage() {
  await enforceRoles(["SYSTEM_ADMIN"]);
  const tenants = await listTenantsForSystemAdmin();

  return <GlobalAuditModule tenants={tenants} />;
}
