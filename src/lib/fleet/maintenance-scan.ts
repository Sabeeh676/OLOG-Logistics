import { isValidTenantId } from "@/lib/audit/request-meta";
import { listFleetMaintenanceSummaries } from "@/lib/fleet/maintenance-service";
import { queueEmail } from "@/lib/notifications/email";
import { queueNotification } from "@/lib/notifications/inapp";
import { queueRolePush } from "@/lib/push/notify-user";
import { prisma } from "@/lib/prisma";
import { env } from "@/lib/env";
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

async function getFleetManagerEmails(tenantId: string): Promise<string[]> {
  const users = await prisma.user.findMany({
    where: {
      tenantId,
      isActive: true,
      role: { in: ["COMPANY_ADMIN", "SUPERVISOR"] },
    },
    select: { email: true },
  });

  return [...new Set(users.map((user) => user.email).filter(Boolean))];
}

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

    const fleetUrl = `${env.app.url}/dashboard/vehicles`;
    const sampleUnits = rows
      .slice(0, 5)
      .map((row) => row.unitNumber)
      .join(", ");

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

    queueRolePush({
      tenantId,
      roles: ["SUPERVISOR", "COMPANY_ADMIN"],
      title: "Fleet PM alert",
      body: message,
      data: { screen: "HomeTab" },
    });

    const emails = await getFleetManagerEmails(tenantId);
    if (emails.length > 0) {
      queueEmail({
        to: emails,
        subject: `Fleet PM alert — ${rows.length} vehicle(s) need review`,
        text: [
          message,
          "",
          sampleUnits ? `Units: ${sampleUnits}${rows.length > 5 ? "…" : ""}` : "",
          "",
          `Open fleet: ${fleetUrl}`,
          "",
          "— OLOG Logistics",
        ]
          .filter((line) => line !== undefined)
          .join("\n"),
        html: `
          <p><strong>${message}</strong></p>
          ${
            sampleUnits
              ? `<p>Units: ${sampleUnits}${rows.length > 5 ? "…" : ""}</p>`
              : ""
          }
          <p><a href="${fleetUrl}">Open fleet maintenance</a></p>
          <p>— OLOG Logistics</p>
        `,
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
