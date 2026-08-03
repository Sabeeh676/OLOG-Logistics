import { isValidTenantId } from "@/lib/audit/request-meta";
import { prisma } from "@/lib/prisma";
import { ensureVehicleSchema } from "@/lib/db/ensure-vehicle-schema";
import {
  computeInServiceDays,
} from "@/lib/vehicles/status-history";
import { VEHICLE_STATUS_LABELS, type VehicleStatus } from "@/lib/vehicles/types";

export type InServiceDaysReportRow = {
  vehicleId: string;
  unitNumber: string;
  vendorName: string | null;
  vin: string;
  status: VehicleStatus;
  statusLabel: string;
  isActive: boolean;
  inServiceAt: string | null;
  offboardedAt: string | null;
  lifespanDays: number;
  groundedInactiveDays: number;
  inServiceDays: number;
};

export type InServiceDaysReportResult = {
  generatedAt: string;
  rows: InServiceDaysReportRow[];
  summary: {
    vehicleCount: number;
    totalInServiceDays: number;
    totalGroundedInactiveDays: number;
    missingInServiceDate: number;
  };
};

export async function getInServiceDaysReport(
  tenantId: string
): Promise<InServiceDaysReportResult> {
  if (!isValidTenantId(tenantId)) {
    return {
      generatedAt: new Date().toISOString(),
      rows: [],
      summary: {
        vehicleCount: 0,
        totalInServiceDays: 0,
        totalGroundedInactiveDays: 0,
        missingInServiceDate: 0,
      },
    };
  }

  await ensureVehicleSchema();

  const vehicles = await prisma.vehicle.findMany({
    where: { tenantId },
    orderBy: [{ vendorName: "asc" }, { unitNumber: "asc" }],
    select: {
      id: true,
      unitNumber: true,
      vendorName: true,
      vin: true,
      status: true,
      isActive: true,
      inServiceAt: true,
      onboardedAt: true,
      offboardedAt: true,
      createdAt: true,
      statusStartAt: true,
      statusEndAt: true,
    },
  });

  const history = await prisma.vehicleStatusHistory.findMany({
    where: {
      tenantId,
      status: "GROUNDED_INACTIVE",
      vehicleId: { in: vehicles.map((v) => v.id) },
    },
    select: {
      vehicleId: true,
      startedAt: true,
      endedAt: true,
    },
  });

  const historyByVehicle = new Map<
    string,
    Array<{ startedAt: Date; endedAt: Date | null }>
  >();
  for (const row of history) {
    const list = historyByVehicle.get(row.vehicleId) ?? [];
    list.push({ startedAt: row.startedAt, endedAt: row.endedAt });
    historyByVehicle.set(row.vehicleId, list);
  }

  const rows: InServiceDaysReportRow[] = vehicles.map((vehicle) => {
    const inServiceAt =
      vehicle.inServiceAt ?? vehicle.onboardedAt ?? vehicle.createdAt;

    let intervals = historyByVehicle.get(vehicle.id) ?? [];

    // Fallback for vehicles that never wrote history rows yet.
    if (
      intervals.length === 0 &&
      vehicle.status === "GROUNDED_INACTIVE" &&
      vehicle.statusStartAt
    ) {
      intervals = [
        {
          startedAt: vehicle.statusStartAt,
          endedAt: vehicle.statusEndAt,
        },
      ];
    }

    const computed = computeInServiceDays({
      inServiceAt,
      offboardedAt: vehicle.offboardedAt,
      groundedInactiveIntervals: intervals,
    });

    return {
      vehicleId: vehicle.id,
      unitNumber: vehicle.unitNumber,
      vendorName: vehicle.vendorName,
      vin: vehicle.vin,
      status: vehicle.status as VehicleStatus,
      statusLabel:
        VEHICLE_STATUS_LABELS[vehicle.status as VehicleStatus] ?? vehicle.status,
      isActive: vehicle.isActive,
      inServiceAt: computed.inServiceAt?.toISOString() ?? null,
      offboardedAt: vehicle.offboardedAt?.toISOString() ?? null,
      lifespanDays: computed.lifespanDays,
      groundedInactiveDays: computed.groundedInactiveDays,
      inServiceDays: computed.inServiceDays,
    };
  });

  return {
    generatedAt: new Date().toISOString(),
    rows,
    summary: {
      vehicleCount: rows.length,
      totalInServiceDays: rows.reduce((sum, row) => sum + row.inServiceDays, 0),
      totalGroundedInactiveDays: rows.reduce(
        (sum, row) => sum + row.groundedInactiveDays,
        0
      ),
      missingInServiceDate: vehicles.filter(
        (v) => !v.inServiceAt && !v.onboardedAt
      ).length,
    },
  };
}

export function inServiceDaysReportToCsv(
  report: InServiceDaysReportResult
): string {
  const header = [
    "Unit",
    "Vendor",
    "VIN",
    "Status",
    "Active",
    "In-Service Date",
    "Offboard Date",
    "Lifespan Days",
    "Grounded Inactive Days",
    "In-Service Days",
  ];

  const lines = report.rows.map((row) =>
    [
      row.unitNumber,
      row.vendorName ?? "",
      row.vin,
      row.statusLabel,
      row.isActive ? "Yes" : "No",
      row.inServiceAt?.slice(0, 10) ?? "",
      row.offboardedAt?.slice(0, 10) ?? "",
      String(row.lifespanDays),
      String(row.groundedInactiveDays),
      String(row.inServiceDays),
    ]
      .map((value) => `"${String(value).replace(/"/g, '""')}"`)
      .join(",")
  );

  return [header.join(","), ...lines].join("\n");
}
