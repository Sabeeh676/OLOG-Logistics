import type { TenantModuleMap, TenantModuleSlug } from "@/types/api";

const MOBILE_FEATURE_MODULES: Record<string, TenantModuleSlug> = {
  shifts: "scheduling",
  availability: "scheduling",
  teamSchedule: "scheduling",
  dispatchBoard: "dispatch",
  locationPing: "gps",
  timecard: "timecard",
  leave: "leave",
  openShifts: "marketplace",
  messages: "communications",
  onboarding: "hr",
  inspections: "inspections",
  tasks: "tasks",
  performance: "performance",
};

export function isMobileFeatureEnabled(
  feature: string,
  modules: TenantModuleMap | undefined
): boolean {
  if (!modules) {
    return true;
  }

  const slug = MOBILE_FEATURE_MODULES[feature];
  if (!slug) {
    return true;
  }

  return modules[slug];
}
