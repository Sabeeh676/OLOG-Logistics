import { TenantsAdminModule } from "@/components/admin/tenants-admin-module";
import { enforceRoles } from "@/lib/auth/guards";
import { listTenantsForSystemAdmin } from "@/lib/admin/tenants";

export default async function AdminTenantsPage() {
  await enforceRoles(["SYSTEM_ADMIN"]);
  const tenants = await listTenantsForSystemAdmin();

  return <TenantsAdminModule initialTenants={tenants} />;
}
