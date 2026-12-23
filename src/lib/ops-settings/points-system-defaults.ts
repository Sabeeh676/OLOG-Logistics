import type { PointsSystemSettings } from "@/lib/ops-settings/types";

function defaultThresholds() {
  return {
    rollingWindowDays: 90,
    atRiskAt: null as number | null,
    terminationAt: null as number | null,
  };
}

function defaultTierPoints() {
  return {
    platinum: null as number | null,
    gold: null as number | null,
    silver: null as number | null,
    bronze: null as number | null,
  };
}

export function createDefaultPointsSystem(): PointsSystemSettings {
  return {
    attendance: {
      enabled: false,
      thresholds: defaultThresholds(),
      reasonPoints: {
        callOffWithoutNotice: 0,
        callOffWithNotice: null,
        noCallNoShow: null,
        late: null,
      },
    },
    safety: {
      enabled: false,
      thresholds: defaultThresholds(),
      tierPoints: defaultTierPoints(),
    },
    quality: {
      enabled: false,
      thresholds: defaultThresholds(),
      tierPoints: defaultTierPoints(),
    },
  };
}