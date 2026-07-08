import { prisma } from "@/lib/prisma";
import { getProfileScheduleItems } from "@/lib/fleet/catalog";
import {
  buildVehicleMaintenanceSummary,
  type VehicleMaintenanceSummary,
} from "@/lib/fleet/maintenance";

async function loadVehicleMaintenanceContext(tenantId: string, vehicleId: string) {
  const vehicle = await prisma.vehicle.findFirst({
    where: { id: vehicleId, tenantId },
    select: {
      id: true,
      make: true,
      baselineMileage: true,
      currentMileage: true,
      maintenanceProfileId: true,
      maintenanceProfile: { select: { id: true, name: true } },
    },
  });

  if (!vehicle) return null;

  const [completions, scheduleItems] = await Promise.all([
    prisma.vehicleMaintenanceCompletion.findMany({
      where: { tenantId, vehicleId },
      select: {
        serviceKey: true,
        serviceName: true,
        completedMileage: true,
        completedAt: true,
      },
      orderBy: { completedAt: "desc" },
    }),
    getProfileScheduleItems(tenantId, vehicle.maintenanceProfileId),
  ]);

  return { vehicle, completions, scheduleItems };
}

export async function getVehicleMaintenanceSummary(
  tenantId: string,
  vehicleId: string
): Promise<VehicleMaintenanceSummary | null> {
  const context = await loadVehicleMaintenanceContext(tenantId, vehicleId);
  if (!context) return null;

  const { vehicle, completions, scheduleItems } = context;

  return buildVehicleMaintenanceSummary({
    vehicleId: vehicle.id,
    make: vehicle.make,
    maintenanceProfileId: vehicle.maintenanceProfileId,
    maintenanceProfileName: vehicle.maintenanceProfile?.name ?? null,
    baselineMileage: vehicle.baselineMileage,
    currentMileage: vehicle.currentMileage,
    scheduleItems,
    completions,
  });
}

export async function listFleetMaintenanceSummaries(
  tenantId: string,
  options?: { activeOnly?: boolean }
): Promise<VehicleMaintenanceSummary[]> {
  const vehicles = await prisma.vehicle.findMany({
    where: {
      tenantId,
      ...(options?.activeOnly === false ? {} : { isActive: true }),
    },
    select: {
      id: true,
      make: true,
      baselineMileage: true,
      currentMileage: true,
      maintenanceProfileId: true,
      maintenanceProfile: { select: { name: true } },
    },
    orderBy: [{ isActive: "desc" }, { unitNumber: "asc" }],
  });

  if (vehicles.length === 0) return [];

  const vehicleIds = vehicles.map((vehicle) => vehicle.id);
  const profileIds = [
    ...new Set(
      vehicles
        .map((vehicle) => vehicle.maintenanceProfileId)
        .filter((id): id is string => Boolean(id))
    ),
  ];

  const [completions, profileItems] = await Promise.all([
    prisma.vehicleMaintenanceCompletion.findMany({
      where: { tenantId, vehicleId: { in: vehicleIds } },
      select: {
        vehicleId: true,
        serviceKey: true,
        serviceName: true,
        completedMileage: true,
        completedAt: true,
      },
      orderBy: { completedAt: "desc" },
    }),
    profileIds.length > 0
      ? prisma.maintenanceProfileItem.findMany({
          where: {
            tenantId,
            profileId: { in: profileIds },
            catalogItem: { isActive: true },
          },
          include: {
            catalogItem: { select: { id: true, category: true, name: true } },
          },
        })
      : Promise.resolve([]),
  ]);

  const completionsByVehicle = new Map<string, typeof completions>();
  for (const row of completions) {
    const bucket = completionsByVehicle.get(row.vehicleId) ?? [];
    bucket.push(row);
    completionsByVehicle.set(row.vehicleId, bucket);
  }

  const scheduleByProfile = new Map<string, ReturnType<typeof mapProfileItem>[]>();
  for (const item of profileItems) {
    const bucket = scheduleByProfile.get(item.profileId) ?? [];
    bucket.push(mapProfileItem(item));
    scheduleByProfile.set(item.profileId, bucket);
  }

  return vehicles.map((vehicle) =>
    buildVehicleMaintenanceSummary({
      vehicleId: vehicle.id,
      make: vehicle.make,
      maintenanceProfileId: vehicle.maintenanceProfileId,
      maintenanceProfileName: vehicle.maintenanceProfile?.name ?? null,
      baselineMileage: vehicle.baselineMileage,
      currentMileage: vehicle.currentMileage,
      scheduleItems: vehicle.maintenanceProfileId
        ? (scheduleByProfile.get(vehicle.maintenanceProfileId) ?? [])
        : [],
      completions: (completionsByVehicle.get(vehicle.id) ?? []).map((row) => ({
        serviceKey: row.serviceKey,
        serviceName: row.serviceName,
        completedMileage: row.completedMileage,
        completedAt: row.completedAt,
      })),
    })
  );
}

function mapProfileItem(item: {
  catalogItemId: string;
  intervalMiles: number;
  alertLevel: import("@/generated/prisma/client").MaintenanceAlertLevel;
  catalogItem: { id: string; category: string; name: string };
}) {
  return {
    catalogItemId: item.catalogItemId,
    serviceKey: item.catalogItemId,
    serviceName: item.catalogItem.name,
    category: item.catalogItem.category,
    intervalMiles: item.intervalMiles,
    alertLevel: item.alertLevel,
  };
}

export type FleetReviewQueueItem =
  | {
      kind: "inspection";
      id: string;
      submittedAt: string;
      inspectionType: string;
      status: string;
      mileage: number | null;
      hasDefects: boolean;
      vehicle: {
        id: string;
        unitNumber: string;
        licensePlate: string | null;
      } | null;
      inspectorName: string;
    }
  | {
      kind: "maintenance";
      vehicleId: string;
      unitNumber: string;
      licensePlate: string | null;
      make: string | null;
      currentMileage: number | null;
      overdueCount: number;
      dueCount: number;
      topItem: {
        serviceName: string;
        status: string;
        alertLevel: string;
        dueAtMileage: number;
      } | null;
    };

export async function getFleetReviewQueue(tenantId: string): Promise<FleetReviewQueueItem[]> {
  const [inspections, maintenanceSummaries, vehicles] = await Promise.all([
    prisma.vehicleInspection.findMany({
      where: {
        tenantId,
        status: { in: ["SUBMITTED", "MAINTENANCE_REQUIRED"] },
      },
      include: {
        employee: { select: { firstName: true, lastName: true } },
        vehicle: { select: { id: true, unitNumber: true, licensePlate: true } },
      },
      orderBy: { submittedAt: "desc" },
      take: 50,
    }),
    listFleetMaintenanceSummaries(tenantId),
    prisma.vehicle.findMany({
      where: { tenantId, isActive: true },
      select: { id: true, unitNumber: true, licensePlate: true, make: true },
    }),
  ]);

  const vehicleMap = new Map(vehicles.map((vehicle) => [vehicle.id, vehicle]));

  const maintenanceItems: FleetReviewQueueItem[] = maintenanceSummaries
    .filter((summary) => summary.overdueCount > 0 || summary.dueCount > 0)
    .map((summary) => {
      const vehicle = vehicleMap.get(summary.vehicleId);
      const topItem =
        summary.items.find((item) => item.status === "OVERDUE") ??
        summary.items.find((item) => item.status === "DUE") ??
        null;

      return {
        kind: "maintenance" as const,
        vehicleId: summary.vehicleId,
        unitNumber: vehicle?.unitNumber ?? "Unknown",
        licensePlate: vehicle?.licensePlate ?? null,
        make: vehicle?.make ?? null,
        currentMileage: summary.currentMileage,
        overdueCount: summary.overdueCount,
        dueCount: summary.dueCount,
        topItem: topItem
          ? {
              serviceName: topItem.serviceName,
              status: topItem.status,
              alertLevel: topItem.alertLevel,
              dueAtMileage: topItem.dueAtMileage,
            }
          : null,
      };
    });

  const inspectionItems: FleetReviewQueueItem[] = inspections.map((inspection) => ({
    kind: "inspection" as const,
    id: inspection.id,
    submittedAt: inspection.submittedAt.toISOString(),
    inspectionType: inspection.inspectionType,
    status: inspection.status,
    mileage: inspection.mileage,
    hasDefects: inspection.hasDefects,
    vehicle: inspection.vehicle
      ? {
          id: inspection.vehicle.id,
          unitNumber: inspection.vehicle.unitNumber,
          licensePlate: inspection.vehicle.licensePlate,
        }
      : null,
    inspectorName: `${inspection.employee.firstName} ${inspection.employee.lastName}`.trim(),
  }));

  return [...maintenanceItems, ...inspectionItems];
}
