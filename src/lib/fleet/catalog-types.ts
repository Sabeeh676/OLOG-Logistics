import type { MaintenanceAlertLevel } from "@/generated/prisma/client";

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

export type ProfileScheduleItem = {
  catalogItemId: string;
  serviceKey: string;
  serviceName: string;
  category: string;
  intervalMiles: number;
  alertLevel: MaintenanceAlertLevel;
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
