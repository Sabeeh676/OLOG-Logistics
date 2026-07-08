import { isValidTenantId } from "@/lib/audit/request-meta";
import { listFleetMaintenanceSummaries } from "@/lib/fleet/maintenance-service";
import { queueNotification } from "@/lib/notifications/inapp";
import { prisma } from "@/lib/prisma";
import { MAINTENANCE_WARNING_MILES } from "@/lib/fleet/maintenance-templates";

export type VehicleMaintenanceScanRow = {
  vehicleId: string;
  unitNumber: string;
  make: string | null;
  overdueCount: number;
  dueCount: number;
  topServiceName: string | null;
};

export type VehicleMaintenanceScanResult = {
  tenantId: string;
  scannedAt: string;
  vehiclesScanned: number;
  alertsTriggered: number;
  rows: VehicleMaintenanceScanRow[];
};

export async function scanTenantVehicleMaintenance(
  tenantId: string
): Promise<VehicleMaintenanceScanResult> {
  const scannedAt = new Date().toISOString();

  if (!isValidTenantId(tenantId)) {
    return {
      tenantId,
      scannedAt,
      vehiclesScanned: 0,
      alertsTriggered: 0,
      rows: [],
    };
  }

  const [summaries, vehicles] = await Promise.all([
    listFleetMaintenanceSummaries(tenantId),
    prisma.vehicle.findMany({
      where: { tenantId, isActive: true },
      select: { id: true, unitNumber: true, make: true },
    }),
  ]);

  const vehicleMap = new Map(vehicles.map((vehicle) => [vehicle.id, vehicle]));
  const rows: VehicleMaintenanceScanRow[] = summaries
    .filter((summary) => summary.overdueCount > 0 || summary.dueCount > 0)
    .map((summary) => {
      const vehicle = vehicleMap.get(summary.vehicleId);
      const topItem =
        summary.items.find((item) => item.status === "OVERDUE") ??
        summary.items.find((item) => item.status === "DUE") ??
        null;

      return {
        vehicleId: summary.vehicleId,
        unitNumber: vehicle?.unitNumber ?? "Unknown",
        make: vehicle?.make ?? null,
        overdueCount: summary.overdueCount,
        dueCount: summary.dueCount,
        topServiceName: topItem?.serviceName ?? null,
      };
    });

  let alertsTriggered = 0;

  if (rows.length > 0) {
    const overdueVehicles = rows.filter((row) => row.overdueCount > 0).length;
    const dueSoonVehicles = rows.length - overdueVehicles;
    const message = [
      `${rows.length} vehicle(s) need PM review.`,
      overdueVehicles > 0 ? `${overdueVehicles} overdue.` : null,
      dueSoonVehicles > 0
        ? `${dueSoonVehicles} due within ${MAINTENANCE_WARNING_MILES} miles.`
        : null,
    ]
      .filter(Boolean)
      .join(" ");

    for (const role of ["SUPERVISOR", "COMPANY_ADMIN"] as const) {
      queueNotification({
        tenantId,
        audience: "ROLE",
        role,
        title: "Fleet preventive maintenance alert",
        message,
        href: "/dashboard/vehicles",
      });
    }

    alertsTriggered = rows.length;
  }

  return {
    tenantId,
    scannedAt,
    vehiclesScanned: vehicles.length,
    alertsTriggered,
    rows,
  };
}

export async function scanAllTenantsVehicleMaintenance(): Promise<{
  tenantsScanned: number;
  alertsTriggered: number;
  results: VehicleMaintenanceScanResult[];
}> {
  const tenants = await prisma.tenant.findMany({
    where: { isActive: true },
    select: { id: true },
  });

  const results: VehicleMaintenanceScanResult[] = [];
  let alertsTriggered = 0;

  for (const tenant of tenants) {
    const result = await scanTenantVehicleMaintenance(tenant.id);
    results.push(result);
    alertsTriggered += result.alertsTriggered;
  }

  return {
    tenantsScanned: tenants.length,
    alertsTriggered,
    results,
  };
}

export async function countActionableVehicleMaintenanceAlerts(
  tenantId: string
): Promise<number> {
  if (!isValidTenantId(tenantId)) return 0;

  const summaries = await listFleetMaintenanceSummaries(tenantId);
  return summaries.reduce(
    (total, summary) => total + summary.overdueCount + summary.dueCount,
    0
  );
}
