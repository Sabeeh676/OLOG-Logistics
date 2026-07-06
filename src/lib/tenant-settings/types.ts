import type { TenantModuleMap } from "@/lib/modules/registry";
import {
  defaultEnabledModules,
  parseEnabledModules,
} from "@/lib/modules/registry";

export type TenantSettingsRecord = {
  id: string;
  tenantId: string;
  clockInRadius: number;
  allowMobileClockIn: boolean;
  blockOutOfBounds: boolean;
  liveGpsEnabled: boolean;
  holidayPayMultiplier: number;
  timesheetAutoApprove: boolean;
  defaultPayrollFormat: string;
  ssoGoogleEnabled: boolean;
  ssoMicrosoftEnabled: boolean;
  requireOnboardingComplete: boolean;
  requireSchedulePublish: boolean;
  enabledModules: TenantModuleMap;
  createdAt: string;
  updatedAt: string;
};

export const CLOCK_IN_RADIUS_PRESETS = [50, 100, 150, 200, 300, 500] as const;

export function serializeTenantSettings(row: {
  id: string;
  tenantId: string;
  clockInRadius: number;
  allowMobileClockIn: boolean;
  blockOutOfBounds: boolean;
  liveGpsEnabled: boolean;
  holidayPayMultiplier: { toString(): string } | number;
  timesheetAutoApprove: boolean;
  defaultPayrollFormat: string;
  ssoGoogleEnabled: boolean;
  ssoMicrosoftEnabled: boolean;
  requireOnboardingComplete?: boolean;
  requireSchedulePublish?: boolean;
  enabledModules?: unknown;
  createdAt: Date;
  updatedAt: Date;
}): TenantSettingsRecord {
  const holidayPayMultiplier = Number(row.holidayPayMultiplier);
  const enabledModules = parseEnabledModules(row.enabledModules);

  if (row.enabledModules == null && !row.liveGpsEnabled) {
    enabledModules.gps = false;
  }

  return {
    id: row.id,
    tenantId: row.tenantId,
    clockInRadius: row.clockInRadius,
    allowMobileClockIn: row.allowMobileClockIn,
    blockOutOfBounds: row.blockOutOfBounds,
    liveGpsEnabled: row.liveGpsEnabled,
    holidayPayMultiplier:
      Number.isFinite(holidayPayMultiplier) && holidayPayMultiplier > 0
        ? holidayPayMultiplier
        : 1.5,
    timesheetAutoApprove: row.timesheetAutoApprove,
    defaultPayrollFormat: row.defaultPayrollFormat,
    ssoGoogleEnabled: row.ssoGoogleEnabled,
    ssoMicrosoftEnabled: row.ssoMicrosoftEnabled,
    requireOnboardingComplete: row.requireOnboardingComplete ?? false,
    requireSchedulePublish: row.requireSchedulePublish ?? true,
    enabledModules,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
