import type { MaintenanceAlertLevel, MaintenanceDueStatus } from "@/generated/prisma/client";
import { MAINTENANCE_WARNING_MILES } from "@/lib/fleet/maintenance-templates";
import type { ProfileScheduleItem } from "@/lib/fleet/catalog-types";

export type MaintenanceDueItem = {
  catalogItemId: string;
  serviceKey: string;
  serviceName: string;
  category: string;
  intervalMiles: number;
  alertLevel: MaintenanceAlertLevel;
  dueAtMileage: number;
  milesRemaining: number;
  status: MaintenanceDueStatus;
  lastCompletedMileage: number | null;
  lastCompletedAt: string | null;
};

export type VehicleMaintenanceSummary = {
  vehicleId: string;
  make: string | null;
  maintenanceProfileId: string | null;
  maintenanceProfileName: string | null;
  hasBaseline: boolean;
  needsIntake: boolean;
  needsProfile: boolean;
  currentMileage: number | null;
  baselineMileage: number | null;
  items: MaintenanceDueItem[];
  overdueCount: number;
  dueCount: number;
  upcomingCount: number;
};

type CompletionRow = {
  serviceKey: string;
  serviceName: string;
  completedMileage: number;
  completedAt: Date;
};

function resolveDueStatus(
  currentMileage: number,
  dueAtMileage: number
): MaintenanceDueStatus {
  if (currentMileage >= dueAtMileage) {
    return "OVERDUE";
  }

  if (currentMileage >= dueAtMileage - MAINTENANCE_WARNING_MILES) {
    return "DUE";
  }

  return "UPCOMING";
}

function latestCompletionsByService(
  completions: CompletionRow[]
): Map<string, CompletionRow> {
  const map = new Map<string, CompletionRow>();

  for (const row of completions) {
    const existing = map.get(row.serviceKey);
    if (!existing || row.completedAt > existing.completedAt) {
      map.set(row.serviceKey, row);
    }
  }

  return map;
}

export function buildMaintenanceDueItem(input: {
  scheduleItem: ProfileScheduleItem;
  baselineMileage: number;
  currentMileage: number;
  lastCompletion: CompletionRow | null;
}): MaintenanceDueItem {
  const anchorMileage = input.lastCompletion?.completedMileage ?? input.baselineMileage;
  const dueAtMileage = anchorMileage + input.scheduleItem.intervalMiles;
  const milesRemaining = dueAtMileage - input.currentMileage;

  return {
    catalogItemId: input.scheduleItem.catalogItemId,
    serviceKey: input.scheduleItem.serviceKey,
    serviceName: input.scheduleItem.serviceName,
    category: input.scheduleItem.category,
    intervalMiles: input.scheduleItem.intervalMiles,
    alertLevel: input.scheduleItem.alertLevel,
    dueAtMileage,
    milesRemaining,
    status: resolveDueStatus(input.currentMileage, dueAtMileage),
    lastCompletedMileage: input.lastCompletion?.completedMileage ?? null,
    lastCompletedAt: input.lastCompletion?.completedAt.toISOString() ?? null,
  };
}

export function buildVehicleMaintenanceSummary(input: {
  vehicleId: string;
  make: string | null;
  maintenanceProfileId: string | null;
  maintenanceProfileName: string | null;
  baselineMileage: number | null;
  currentMileage: number | null;
  scheduleItems: ProfileScheduleItem[];
  completions: CompletionRow[];
}): VehicleMaintenanceSummary {
  const hasBaseline = input.baselineMileage != null;
  const needsIntake = !hasBaseline;
  const needsProfile = !input.maintenanceProfileId;

  if (!hasBaseline || input.currentMileage == null || !input.maintenanceProfileId) {
    return {
      vehicleId: input.vehicleId,
      make: input.make,
      maintenanceProfileId: input.maintenanceProfileId,
      maintenanceProfileName: input.maintenanceProfileName,
      hasBaseline,
      needsIntake,
      needsProfile,
      currentMileage: input.currentMileage,
      baselineMileage: input.baselineMileage,
      items: [],
      overdueCount: 0,
      dueCount: 0,
      upcomingCount: 0,
    };
  }

  if (input.scheduleItems.length === 0) {
    return {
      vehicleId: input.vehicleId,
      make: input.make,
      maintenanceProfileId: input.maintenanceProfileId,
      maintenanceProfileName: input.maintenanceProfileName,
      hasBaseline,
      needsIntake,
      needsProfile: false,
      currentMileage: input.currentMileage,
      baselineMileage: input.baselineMileage,
      items: [],
      overdueCount: 0,
      dueCount: 0,
      upcomingCount: 0,
    };
  }

  const completionMap = latestCompletionsByService(input.completions);
  const items = input.scheduleItems.map((scheduleItem) =>
    buildMaintenanceDueItem({
      scheduleItem,
      baselineMileage: input.baselineMileage!,
      currentMileage: input.currentMileage!,
      lastCompletion: completionMap.get(scheduleItem.serviceKey) ?? null,
    })
  );

  return {
    vehicleId: input.vehicleId,
    make: input.make,
    maintenanceProfileId: input.maintenanceProfileId,
    maintenanceProfileName: input.maintenanceProfileName,
    hasBaseline,
    needsIntake,
    needsProfile: false,
    currentMileage: input.currentMileage,
    baselineMileage: input.baselineMileage,
    items,
    overdueCount: items.filter((item) => item.status === "OVERDUE").length,
    dueCount: items.filter((item) => item.status === "DUE").length,
    upcomingCount: items.filter((item) => item.status === "UPCOMING").length,
  };
}

export function countActionableMaintenanceItems(
  summaries: VehicleMaintenanceSummary[]
): number {
  return summaries.reduce(
    (total, summary) => total + summary.overdueCount + summary.dueCount,
    0
  );
}

export const MAINTENANCE_STATUS_LABELS: Record<MaintenanceDueStatus, string> = {
  UPCOMING: "Upcoming",
  DUE: "Due Soon",
  OVERDUE: "Overdue",
};

export const MAINTENANCE_STATUS_CLASSES: Record<MaintenanceDueStatus, string> = {
  UPCOMING: "bg-slate-100 text-slate-700",
  DUE: "bg-amber-100 text-amber-800",
  OVERDUE: "bg-red-50 text-red-700",
};

export const ALERT_LEVEL_PRIORITY: Record<MaintenanceAlertLevel, number> = {
  HIGH: 4,
  MEDIUM: 3,
  NORMAL: 2,
  LOW: 1,
};
