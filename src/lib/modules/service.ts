import { ApiError } from "@/lib/api/errors";
import { ensureTenantModulesSchema } from "@/lib/db/ensure-tenant-modules-schema";
import {
  defaultEnabledModules,
  mergeEnabledModules,
  parseEnabledModules,
  type TenantModuleMap,
  type TenantModuleSlug,
} from "@/lib/modules/registry";
import { prisma } from "@/lib/prisma";
import { ensureTenantSettings } from "@/lib/tenant-settings/service";

type TenantSettingsRow = {
  enabledModules: unknown;
  liveGpsEnabled: boolean;
};

async function loadSettingsRow(tenantId: string): Promise<TenantSettingsRow | null> {
  await ensureTenantModulesSchema();
  await ensureTenantSettings(tenantId);

  return prisma.tenantSetting.findUnique({
    where: { tenantId },
    select: {
      enabledModules: true,
      liveGpsEnabled: true,
    },
  });
}

export async function getTenantEnabledModules(
  tenantId: string
): Promise<TenantModuleMap> {
  const row = await loadSettingsRow(tenantId);
  if (!row) {
    return defaultEnabledModules();
  }

  const modules = parseEnabledModules(row.enabledModules);

  if (row.enabledModules == null && !row.liveGpsEnabled) {
    modules.gps = false;
  }

  return modules;
}

export async function updateTenantEnabledModules(
  tenantId: string,
  patch: Partial<TenantModuleMap>
): Promise<TenantModuleMap> {
  await ensureTenantModulesSchema();
  await ensureTenantSettings(tenantId);

  const current = await getTenantEnabledModules(tenantId);
  const merged = mergeEnabledModules(current, patch);

  await prisma.tenantSetting.update({
    where: { tenantId },
    data: {
      enabledModules: merged,
      ...(typeof patch.gps === "boolean" && { liveGpsEnabled: patch.gps }),
    },
  });

  return merged;
}

export function isTenantModuleEnabled(
  modules: TenantModuleMap | undefined,
  slug: TenantModuleSlug
): boolean {
  if (!modules) {
    return true;
  }
  return modules[slug];
}

export async function assertTenantModuleEnabled(
  tenantId: string,
  slug: TenantModuleSlug
): Promise<TenantModuleMap> {
  const modules = await getTenantEnabledModules(tenantId);

  if (!modules[slug]) {
    throw new ApiError(
      403,
      "This feature is not enabled for your company. Contact your administrator."
    );
  }

  return modules;
}

export async function isLiveGpsOperational(tenantId: string): Promise<boolean> {
  const row = await loadSettingsRow(tenantId);
  if (!row) {
    return true;
  }

  const modules = parseEnabledModules(row.enabledModules);
  if (row.enabledModules != null && !modules.gps) {
    return false;
  }

  return row.liveGpsEnabled;
}
