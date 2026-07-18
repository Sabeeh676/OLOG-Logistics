import { prisma, withPrismaRetry } from "@/lib/prisma";
import { updateTenantEnabledModules } from "@/lib/modules/service";
import type { TenantModuleMap } from "@/lib/modules/registry";
import { ensureNavOrderSchema } from "@/lib/db/ensure-nav-order-schema";
import { getConfigurableNavHrefs } from "@/lib/navigation/configurable-nav";
import { parseNavOrder } from "@/lib/navigation/nav-order";
import {
  serializeTenantSettings,
  type TenantSettingsRecord,
} from "@/lib/tenant-settings/types";
import { withTenant } from "@/lib/tenant/context";

export async function ensureTenantSettings(
  tenantId: string
): Promise<TenantSettingsRecord> {
  return withPrismaRetry(async () => {
    await ensureNavOrderSchema();

    const existing = await prisma.tenantSetting.findUnique({
      where: { tenantId },
    });

    if (existing) {
      return serializeTenantSettings(existing);
    }

    const created = await prisma.tenantSetting.create({
      data: withTenant(tenantId, {
        clockInRadius: 150,
        allowMobileClockIn: true,
        blockOutOfBounds: false,
        liveGpsEnabled: true,
        holidayPayMultiplier: 1.5,
        timesheetAutoApprove: false,
        defaultPayrollFormat: "STANDARD",
        ssoGoogleEnabled: true,
        ssoMicrosoftEnabled: true,
        requireOnboardingComplete: false,
        requireSchedulePublish: true,
        schedulePublishMigrated: false,
      }),
    });

    return serializeTenantSettings(created);
  });
}

export async function getTenantSettings(
  tenantId: string
): Promise<TenantSettingsRecord> {
  return ensureTenantSettings(tenantId);
}

export async function updateTenantSettings(
  tenantId: string,
  data: {
    clockInRadius?: number;
    allowMobileClockIn?: boolean;
    blockOutOfBounds?: boolean;
    liveGpsEnabled?: boolean;
    holidayPayMultiplier?: number;
    timesheetAutoApprove?: boolean;
    defaultPayrollFormat?: string;
    ssoGoogleEnabled?: boolean;
    ssoMicrosoftEnabled?: boolean;
    requireOnboardingComplete?: boolean;
    requireSchedulePublish?: boolean;
    enabledModules?: Partial<TenantModuleMap>;
    navOrder?: string[];
  }
): Promise<TenantSettingsRecord> {
  await ensureTenantSettings(tenantId);

  if (data.enabledModules) {
    await updateTenantEnabledModules(tenantId, data.enabledModules);
  }

  const policyPatch = {
    ...(data.clockInRadius !== undefined && { clockInRadius: data.clockInRadius }),
    ...(data.allowMobileClockIn !== undefined && {
      allowMobileClockIn: data.allowMobileClockIn,
    }),
    ...(data.blockOutOfBounds !== undefined && {
      blockOutOfBounds: data.blockOutOfBounds,
    }),
    ...(data.liveGpsEnabled !== undefined && { liveGpsEnabled: data.liveGpsEnabled }),
    ...(data.holidayPayMultiplier !== undefined && {
      holidayPayMultiplier: data.holidayPayMultiplier,
    }),
    ...(data.timesheetAutoApprove !== undefined && {
      timesheetAutoApprove: data.timesheetAutoApprove,
    }),
    ...(data.defaultPayrollFormat !== undefined && {
      defaultPayrollFormat: data.defaultPayrollFormat,
    }),
    ...(data.ssoGoogleEnabled !== undefined && {
      ssoGoogleEnabled: data.ssoGoogleEnabled,
    }),
    ...(data.ssoMicrosoftEnabled !== undefined && {
      ssoMicrosoftEnabled: data.ssoMicrosoftEnabled,
    }),
    ...(data.requireOnboardingComplete !== undefined && {
      requireOnboardingComplete: data.requireOnboardingComplete,
    }),
    ...(data.requireSchedulePublish !== undefined && {
      requireSchedulePublish: data.requireSchedulePublish,
    }),
    ...(data.navOrder !== undefined && {
      navOrder: parseNavOrder(data.navOrder, getConfigurableNavHrefs()),
    }),
  };

  if (Object.keys(policyPatch).length > 0) {
    await prisma.tenantSetting.update({
      where: { tenantId },
      data: policyPatch,
    });
  }

  return ensureTenantSettings(tenantId);
}

export async function getTenantNavOrder(tenantId: string): Promise<string[]> {
  await ensureNavOrderSchema();
  await ensureTenantSettings(tenantId);

  const row = await prisma.tenantSetting.findUnique({
    where: { tenantId },
    select: { navOrder: true },
  });

  return parseNavOrder(row?.navOrder, getConfigurableNavHrefs());
}
