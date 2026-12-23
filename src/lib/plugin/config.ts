import type { OpsSettings } from "@/lib/ops-settings/types";
import { createDefaultEnabledSyncJobs } from "@/lib/ops-settings/plugin-sync-jobs";
import {
  resolveCompanyTimezone,
  resolveStationTimezone,
} from "@/lib/ops-settings/resolve-timezone";

export type PluginConfigStation = {
  code: string;
  name: string;
  timezone: string;
};

export type PluginWave = {
  id: string;
  label: string;
  timeIn: string;
  timeOut: string;
  stationCode: string;
};

export type PluginConfigResponse = {
  companyTimezone: string;
  stations: PluginConfigStation[];
  defaultStationCode: string | null;
  waves: PluginWave[];
  amazon: {
    companyId: string;
    dspCode: string;
    performanceUrl: string;
    confirmed: boolean;
  };
  dailySync: OpsSettings["dailySync"];
  enabledSyncJobs: Record<string, boolean>;
};

export function buildPluginConfig(ops: OpsSettings): PluginConfigResponse {
  const enabledSyncJobs = {
    ...createDefaultEnabledSyncJobs(),
    ...(ops.dailySync.enabledJobs ?? {}),
  };

  const companyTimezone = resolveCompanyTimezone(ops.companyTimezone);

  return {
    companyTimezone,
    stations: ops.stations.map((station) => ({
      code: station.code,
      name: station.name,
      timezone: resolveStationTimezone(station.timezone, companyTimezone),
    })),
    defaultStationCode: ops.stations[0]?.code ?? null,
    waves: ops.waves.map((wave) => ({
      id: wave.id,
      label: wave.label,
      timeIn: wave.timeIn,
      timeOut: wave.timeOut,
      stationCode: wave.stationCode,
    })),
    amazon: { ...ops.amazon },
    dailySync: { ...ops.dailySync, enabledJobs: enabledSyncJobs },
    enabledSyncJobs,
  };
}