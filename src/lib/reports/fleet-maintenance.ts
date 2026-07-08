import { isValidTenantId } from "@/lib/audit/request-meta";
import type { MaintenanceAlertLevel } from "@/generated/prisma/client";
import { MAINTENANCE_ALERT_LEVEL_LABELS } from "@/lib/fleet/catalog-types";
import {
  MILEAGE_ALERT_BAND_LABELS,
  MILEAGE_ALERT_BAND_PRIORITY,
  resolveMileageAlertBand,
  type MileageAlertBand,
} from "@/lib/fleet/mileage-alert-band";
import { listFleetMaintenanceSummaries } from "@/lib/fleet/maintenance-service";
import { ALERT_LEVEL_PRIORITY } from "@/lib/fleet/maintenance";
import { prisma } from "@/lib/prisma";

export type FleetMaintenanceReportRow = {
  vehicleId: string;
  unitNumber: string;
  licensePlate: string | null;
  make: string | null;
  model: string | null;
  year: number | null;
  profileName: string | null;
  currentMileage: number | null;
  category: string;
  serviceName: string;
  intervalMiles: number;
  dueAtMileage: number;
  milesRemaining: number;
  mileageBand: MileageAlertBand;
  mileageBandLabel: string;
  alertLevel: MaintenanceAlertLevel;
  alertLevelLabel: string;
};

export type FleetMaintenanceReportResult = {
  generatedAt: string;
  rows: FleetMaintenanceReportRow[];
  summary: {
    totalServices: number;
    byMileageBand: Record<MileageAlertBand, number>;
    byAlertLevel: Record<MaintenanceAlertLevel, number>;
  };
};

export async function getFleetMaintenanceReport(
  tenantId: string,
  options?: { alertLevel?: MaintenanceAlertLevel; mileageBand?: MileageAlertBand }
): Promise<FleetMaintenanceReportResult> {
  const emptyByBand: Record<MileageAlertBand, number> = {
    GREEN: 0,
    BLUE: 0,
    YELLOW: 0,
    RED: 0,
  };

  const emptyByLevel: Record<MaintenanceAlertLevel, number> = {
    LOW: 0,
    NORMAL: 0,
    MEDIUM: 0,
    HIGH: 0,
  };

  if (!isValidTenantId(tenantId)) {
    return {
      generatedAt: new Date().toISOString(),
      rows: [],
      summary: {
        totalServices: 0,
        byMileageBand: emptyByBand,
        byAlertLevel: emptyByLevel,
      },
    };
  }

  const [summaries, vehicles] = await Promise.all([
    listFleetMaintenanceSummaries(tenantId),
    prisma.vehicle.findMany({
      where: { tenantId, isActive: true },
      select: {
        id: true,
        unitNumber: true,
        licensePlate: true,
        make: true,
        model: true,
        year: true,
      },
    }),
  ]);

  const vehicleMap = new Map(vehicles.map((vehicle) => [vehicle.id, vehicle]));
  const rows: FleetMaintenanceReportRow[] = [];

  for (const summary of summaries) {
    const vehicle = vehicleMap.get(summary.vehicleId);
    if (!vehicle) continue;

    for (const item of summary.items) {
      const mileageBand = resolveMileageAlertBand(item.milesRemaining);

      if (options?.alertLevel && item.alertLevel !== options.alertLevel) continue;
      if (options?.mileageBand && mileageBand !== options.mileageBand) continue;

      rows.push({
        vehicleId: summary.vehicleId,
        unitNumber: vehicle.unitNumber,
        licensePlate: vehicle.licensePlate,
        make: vehicle.make,
        model: vehicle.model,
        year: vehicle.year,
        profileName: summary.maintenanceProfileName,
        currentMileage: summary.currentMileage,
        category: item.category,
        serviceName: item.serviceName,
        intervalMiles: item.intervalMiles,
        dueAtMileage: item.dueAtMileage,
        milesRemaining: item.milesRemaining,
        mileageBand,
        mileageBandLabel: MILEAGE_ALERT_BAND_LABELS[mileageBand],
        alertLevel: item.alertLevel,
        alertLevelLabel: MAINTENANCE_ALERT_LEVEL_LABELS[item.alertLevel],
      });
    }
  }

  rows.sort((a, b) => {
    const bandDiff =
      MILEAGE_ALERT_BAND_PRIORITY[a.mileageBand] - MILEAGE_ALERT_BAND_PRIORITY[b.mileageBand];
    if (bandDiff !== 0) return bandDiff;

    const alertDiff = ALERT_LEVEL_PRIORITY[b.alertLevel] - ALERT_LEVEL_PRIORITY[a.alertLevel];
    if (alertDiff !== 0) return alertDiff;

    return a.milesRemaining - b.milesRemaining;
  });

  const byMileageBand = { ...emptyByBand };
  const byAlertLevel = { ...emptyByLevel };

  for (const row of rows) {
    byMileageBand[row.mileageBand] += 1;
    byAlertLevel[row.alertLevel] += 1;
  }

  return {
    generatedAt: new Date().toISOString(),
    rows,
    summary: {
      totalServices: rows.length,
      byMileageBand,
      byAlertLevel,
    },
  };
}

function csvEscape(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

export function fleetMaintenanceReportToCsv(report: FleetMaintenanceReportResult): string {
  const header = [
    "Unit",
    "License Plate",
    "Make",
    "Model",
    "Year",
    "Profile",
    "Category",
    "Service",
    "Current Mileage",
    "Due At Mileage",
    "Miles Remaining",
    "Mileage Alert",
    "Profile Alert Level",
    "Interval Miles",
  ].join(",");

  const lines = report.rows.map((row) =>
    [
      csvEscape(row.unitNumber),
      csvEscape(row.licensePlate ?? ""),
      csvEscape(row.make ?? ""),
      csvEscape(row.model ?? ""),
      row.year ?? "",
      csvEscape(row.profileName ?? ""),
      csvEscape(row.category),
      csvEscape(row.serviceName),
      row.currentMileage ?? "",
      row.dueAtMileage,
      row.milesRemaining,
      csvEscape(row.mileageBandLabel),
      csvEscape(row.alertLevelLabel),
      row.intervalMiles,
    ].join(",")
  );

  return [header, ...lines].join("\n");
}
