import type { MaintenanceAlertLevel } from "@/generated/prisma/client";
import { DEFAULT_MAINTENANCE_CATALOG } from "@/lib/fleet/catalog-seed";
import { prisma } from "@/lib/prisma";
import { withTenant } from "@/lib/tenant/context";

export type CatalogItemRecord = {
  id: string;
  category: string;
  name: string;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type ProfileItemInput = {
  catalogItemId: string;
  intervalMiles: number;
  alertLevel: MaintenanceAlertLevel;
};

export type MaintenanceProfileRecord = {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  itemCount: number;
  vehicleCount: number;
  items: Array<{
    id: string;
    catalogItemId: string;
    category: string;
    name: string;
    intervalMiles: number;
    alertLevel: MaintenanceAlertLevel;
  }>;
  createdAt: string;
  updatedAt: string;
};

export const MAINTENANCE_ALERT_LEVEL_LABELS: Record<MaintenanceAlertLevel, string> = {
  LOW: "Low",
  NORMAL: "Normal",
  MEDIUM: "Medium",
  HIGH: "High",
};

export const MAINTENANCE_ALERT_LEVEL_CLASSES: Record<MaintenanceAlertLevel, string> = {
  LOW: "bg-slate-100 text-slate-700",
  NORMAL: "bg-blue-50 text-blue-700",
  MEDIUM: "bg-amber-100 text-amber-800",
  HIGH: "bg-red-50 text-red-700",
};

export async function ensureMaintenanceCatalogSeeded(tenantId: string): Promise<void> {
  const existing = await prisma.maintenanceCatalogItem.count({ where: { tenantId } });
  if (existing > 0) return;

  await prisma.maintenanceCatalogItem.createMany({
    data: DEFAULT_MAINTENANCE_CATALOG.map((item, index) =>
      withTenant(tenantId, {
        category: item.category,
        name: item.name,
        sortOrder: index + 1,
        isActive: true,
      })
    ),
  });
}

export function serializeCatalogItem(item: {
  id: string;
  category: string;
  name: string;
  sortOrder: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}): CatalogItemRecord {
  return {
    id: item.id,
    category: item.category,
    name: item.name,
    sortOrder: item.sortOrder,
    isActive: item.isActive,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  };
}

export async function listCatalogItems(tenantId: string, activeOnly = false) {
  await ensureMaintenanceCatalogSeeded(tenantId);

  const items = await prisma.maintenanceCatalogItem.findMany({
    where: {
      tenantId,
      ...(activeOnly ? { isActive: true } : {}),
    },
    orderBy: [{ category: "asc" }, { sortOrder: "asc" }, { name: "asc" }],
  });

  return items.map(serializeCatalogItem);
}

export async function serializeMaintenanceProfile(profile: {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  items: Array<{
    id: string;
    catalogItemId: string;
    intervalMiles: number;
    alertLevel: MaintenanceAlertLevel;
    catalogItem: { category: string; name: string };
  }>;
  _count?: { vehicles: number };
}): Promise<MaintenanceProfileRecord> {
  return {
    id: profile.id,
    name: profile.name,
    description: profile.description,
    isActive: profile.isActive,
    itemCount: profile.items.length,
    vehicleCount: profile._count?.vehicles ?? 0,
    items: profile.items.map((item) => ({
      id: item.id,
      catalogItemId: item.catalogItemId,
      category: item.catalogItem.category,
      name: item.catalogItem.name,
      intervalMiles: item.intervalMiles,
      alertLevel: item.alertLevel,
    })),
    createdAt: profile.createdAt.toISOString(),
    updatedAt: profile.updatedAt.toISOString(),
  };
}

const profileInclude = {
  items: {
    include: {
      catalogItem: { select: { category: true, name: true } },
    },
  },
  _count: { select: { vehicles: true } },
};

export async function listMaintenanceProfiles(tenantId: string, activeOnly = false) {
  await ensureMaintenanceCatalogSeeded(tenantId);

  const profiles = await prisma.maintenanceProfile.findMany({
    where: {
      tenantId,
      ...(activeOnly ? { isActive: true } : {}),
    },
    include: profileInclude,
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
  });

  return Promise.all(profiles.map(serializeMaintenanceProfile));
}

export async function getMaintenanceProfile(tenantId: string, profileId: string) {
  const profile = await prisma.maintenanceProfile.findFirst({
    where: { id: profileId, tenantId },
    include: profileInclude,
  });

  if (!profile) return null;
  return serializeMaintenanceProfile(profile);
}

export type ProfileScheduleItem = {
  catalogItemId: string;
  serviceKey: string;
  serviceName: string;
  category: string;
  intervalMiles: number;
  alertLevel: MaintenanceAlertLevel;
};

export async function getProfileScheduleItems(
  tenantId: string,
  profileId: string | null | undefined
): Promise<ProfileScheduleItem[]> {
  if (!profileId) return [];

  const items = await prisma.maintenanceProfileItem.findMany({
    where: { tenantId, profileId, catalogItem: { isActive: true } },
    include: {
      catalogItem: { select: { id: true, category: true, name: true } },
    },
    orderBy: [{ catalogItem: { category: "asc" } }, { catalogItem: { sortOrder: "asc" } }],
  });

  return items.map((item) => ({
    catalogItemId: item.catalogItemId,
    serviceKey: item.catalogItemId,
    serviceName: item.catalogItem.name,
    category: item.catalogItem.category,
    intervalMiles: item.intervalMiles,
    alertLevel: item.alertLevel,
  }));
}
