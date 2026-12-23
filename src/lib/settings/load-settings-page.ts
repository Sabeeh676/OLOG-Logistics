import { enforceRoles } from "@/lib/auth/guards";
import { getOpsSettings } from "@/lib/ops-settings/service";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";

export async function loadSettingsPageContext() {
  const session = await enforceRoles(["COMPANY_ADMIN"]);
  const tenantId = session.user.tenantId;

  if (!tenantId) {
    return { session, tenantId: null as null, ops: null, tenantName: session.user.tenantName };
  }

  await ensureTenantExists(tenantId);
  const ops = await getOpsSettings(tenantId);

  return {
    session,
    tenantId,
    ops,
    tenantName: session.user.tenantName,
  };
}