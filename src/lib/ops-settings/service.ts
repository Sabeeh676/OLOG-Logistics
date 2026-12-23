import { ensureOpsSettingsSchema } from "@/lib/db/ensure-ops-settings-schema";
import { parseOpsSettings } from "@/lib/ops-settings/parse";
import type { OpsSettings, OpsSettingsRecord } from "@/lib/ops-settings/types";
import { prisma, withPrismaRetry } from "@/lib/prisma";
import { ensureTenantSettings } from "@/lib/tenant-settings/service";

type TenantSettingRow = {
  opsSettings?: unknown;
  updatedAt: Date;
};

async function readOpsRow(tenantId: string): Promise<TenantSettingRow | null> {
  await ensureOpsSettingsSchema();
  await ensureTenantSettings(tenantId);

  return prisma.tenantSetting.findUnique({
    where: { tenantId },
    select: { opsSettings: true, updatedAt: true },
  });
}

export async function getOpsSettings(tenantId: string): Promise<OpsSettingsRecord> {
  const row = await withPrismaRetry(() => readOpsRow(tenantId));
  const settings = parseOpsSettings(row?.opsSettings);

  return {
    ...settings,
    tenantId,
    updatedAt: (row?.updatedAt ?? new Date()).toISOString(),
  };
}

export async function updateOpsSettings(
  tenantId: string,
  patch: Record<string, unknown>
): Promise<OpsSettingsRecord> {
  await ensureOpsSettingsSchema();
  await ensureTenantSettings(tenantId);

  const current = await getOpsSettings(tenantId);
  const { tenantId: _tid, updatedAt: _ua, ...currentOps } = current;
  const merged = parseOpsSettings({ ...currentOps, ...patch });

  const updated = await prisma.tenantSetting.update({
    where: { tenantId },
    data: {
      opsSettings: merged,
    },
    select: { opsSettings: true, updatedAt: true },
  });

  return {
    ...parseOpsSettings(updated.opsSettings),
    tenantId,
    updatedAt: updated.updatedAt.toISOString(),
  };
}