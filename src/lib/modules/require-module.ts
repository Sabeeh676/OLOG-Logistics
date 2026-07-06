import { resolveTenantId } from "@/lib/tenant/context";
import { assertTenantModuleEnabled } from "@/lib/modules/service";
import type { TenantModuleSlug } from "@/lib/modules/registry";

export async function requireTenantModule(slug: TenantModuleSlug): Promise<void> {
  const tenantId = await resolveTenantId();
  await assertTenantModuleEnabled(tenantId, slug);
}
