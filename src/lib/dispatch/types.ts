import { formatFullName } from "@/lib/employees/types";
import {
  isDriverCompliant,
  isVehicleDispatchCompliant,
} from "@/lib/dispatch/compliance-utils";

export type RouteStatus = "PENDING" | "EN_ROUTE" | "DELIVERED" | "CANCELLED";

export type RouteDriverSummary = {
  id: string;
  firstName: string;
  lastName: string;
  employeeCode: string;
  licenseExpiration: string | null;
};

export type RouteVehicleSummary = {
  id: string;
  unitNumber: string;
  make: string | null;
  model: string | null;
  licensePlate: string | null;
  insuranceExpiration: string | null;
};

export type DispatchRecord = {
  id: string;
  tenantId: string;
  routeNumber: string;
  origin: string;
  destination: string;
  status: RouteStatus;
  driverId: string | null;
  vehicleId: string | null;
  notes: string | null;
  scheduledStartAt: string | null;
  scheduledEndAt: string | null;
  shiftId: string | null;
  deployedAt: string | null;
  deliveredAt: string | null;
  createdAt: string;
  updatedAt: string;
  driver: RouteDriverSummary | null;
  vehicle: RouteVehicleSummary | null;
};

export type AssignableDriver = {
  id: string;
  label: string;
  employeeCode: string;
  compliant: boolean;
  licenseExpiration: string | null;
};

export type AssignableVehicle = {
  id: string;
  label: string;
  unitNumber: string;
  compliant: boolean;
  insuranceExpiration: string | null;
};

export type DispatchFormValues = {
  origin: string;
  destination: string;
  driverId: string;
  vehicleId: string;
  scheduledStartAt: string;
  scheduledEndAt: string;
  notes: string;
};

export const ROUTE_STATUS_LABELS: Record<RouteStatus, string> = {
  PENDING: "Pending",
  EN_ROUTE: "En Route",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};

export const ROUTE_STATUS_STYLES: Record<RouteStatus, string> = {
  PENDING: "bg-amber-50 text-amber-800",
  EN_ROUTE: "bg-blue-50 text-blue-800",
  DELIVERED: "bg-emerald-50 text-emerald-700",
  CANCELLED: "bg-slate-100 text-slate-600",
};

export function generateRouteNumber(): string {
  return `RT-${Date.now().toString(36).toUpperCase()}`;
}

export function formatVehicleLabel(vehicle: {
  unitNumber: string;
  make: string | null;
  model: string | null;
  licensePlate: string | null;
}): string {
  const details = [vehicle.make, vehicle.model].filter(Boolean).join(" ");
  const plate = vehicle.licensePlate ? ` · ${vehicle.licensePlate}` : "";
  return `${vehicle.unitNumber}${details ? ` (${details})` : ""}${plate}`;
}

export function serializeRoute(route: {
  id: string;
  tenantId: string;
  routeNumber: string;
  origin: string;
  destination: string;
  status: RouteStatus;
  driverId: string | null;
  vehicleId: string | null;
  notes: string | null;
  scheduledStartAt: Date | null;
  scheduledEndAt: Date | null;
  shiftId: string | null;
  deployedAt: Date | null;
  deliveredAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  driver?: {
    id: string;
    firstName: string;
    lastName: string;
    employeeCode: string;
    licenseExpiration: Date | null;
  } | null;
  vehicle?: {
    id: string;
    unitNumber: string;
    make: string | null;
    model: string | null;
    licensePlate: string | null;
    insuranceExpiration: Date | null;
  } | null;
}): DispatchRecord {
  return {
    id: route.id,
    tenantId: route.tenantId,
    routeNumber: route.routeNumber,
    origin: route.origin,
    destination: route.destination,
    status: route.status,
    driverId: route.driverId,
    vehicleId: route.vehicleId,
    notes: route.notes,
    scheduledStartAt: route.scheduledStartAt?.toISOString() ?? null,
    scheduledEndAt: route.scheduledEndAt?.toISOString() ?? null,
    shiftId: route.shiftId ?? null,
    deployedAt: route.deployedAt?.toISOString() ?? null,
    deliveredAt: route.deliveredAt?.toISOString() ?? null,
    createdAt: route.createdAt.toISOString(),
    updatedAt: route.updatedAt.toISOString(),
    driver: route.driver
      ? {
          id: route.driver.id,
          firstName: route.driver.firstName,
          lastName: route.driver.lastName,
          employeeCode: route.driver.employeeCode,
          licenseExpiration: route.driver.licenseExpiration?.toISOString() ?? null,
        }
      : null,
    vehicle: route.vehicle
      ? {
          id: route.vehicle.id,
          unitNumber: route.vehicle.unitNumber,
          make: route.vehicle.make,
          model: route.vehicle.model,
          licensePlate: route.vehicle.licensePlate,
          insuranceExpiration: route.vehicle.insuranceExpiration?.toISOString() ?? null,
        }
      : null,
  };
}

export function toAssignableDriver(employee: {
  id: string;
  firstName: string;
  lastName: string;
  employeeCode: string;
  isActive: boolean;
  licenseExpiration: Date | null;
}): AssignableDriver {
  const compliant = isDriverCompliant(employee);
  const name = formatFullName(employee.firstName, employee.lastName);

  return {
    id: employee.id,
    employeeCode: employee.employeeCode,
    label: compliant ? `${name} (${employee.employeeCode})` : `${name} — Non-Compliant`,
    compliant,
    licenseExpiration: employee.licenseExpiration?.toISOString() ?? null,
  };
}

export function toAssignableVehicle(vehicle: {
  id: string;
  unitNumber: string;
  make: string | null;
  model: string | null;
  licensePlate: string | null;
  isActive: boolean;
  status: string;
  insuranceExpiration: Date | null;
}): AssignableVehicle {
  const compliant = isVehicleDispatchCompliant(vehicle);
  const baseLabel = formatVehicleLabel(vehicle);

  return {
    id: vehicle.id,
    unitNumber: vehicle.unitNumber,
    label: compliant ? baseLabel : `${baseLabel} — Non-Compliant`,
    compliant,
    insuranceExpiration: vehicle.insuranceExpiration?.toISOString() ?? null,
  };
}

export function isActiveDispatch(status: RouteStatus): boolean {
  return status === "PENDING" || status === "EN_ROUTE";
}
