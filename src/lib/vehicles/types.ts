export type VehicleStatus =
  | "ACTIVE"
  | "GROUNDED_ACTIVE"
  | "GROUNDED_INACTIVE"
  | "OUT_OF_SERVICE"
  | "MAINTENANCE";

export type VehicleRecord = {
  id: string;
  tenantId: string;
  unitNumber: string;
  make: string | null;
  model: string | null;
  year: number | null;
  licensePlate: string | null;
  vin: string;
  status: VehicleStatus;
  statusReason: string | null;
  statusStartAt: string | null;
  statusEndAt: string | null;
  onboardedAt: string | null;
  offboardedAt: string | null;
  vendorName: string | null;
  insuranceExpiration: string | null;
  currentMileage: number | null;
  baselineMileage: number | null;
  baselineMileageAt: string | null;
  lastMileageAt: string | null;
  inServiceAt: string | null;
  maintenanceProfileId: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type VehicleFormValues = {
  unitNumber: string;
  make: string;
  model: string;
  year: string;
  licensePlate: string;
  status: VehicleStatus;
  statusReason: string;
  statusStartAt: string;
  statusEndAt: string;
  onboardedAt: string;
  offboardedAt: string;
  inServiceAt: string;
  vendorName: string;
  insuranceExpiration: string;
  vin: string;
  maintenanceProfileId: string;
  miles: string;
};

export const VEHICLE_STATUS_LABELS: Record<VehicleStatus, string> = {
  ACTIVE: "Operational",
  GROUNDED_ACTIVE: "Grounded (active)",
  GROUNDED_INACTIVE: "Grounded (inactive)",
  OUT_OF_SERVICE: "Out of Service",
  MAINTENANCE: "Maintenance",
};

export const VEHICLE_STATUS_OPTIONS: VehicleStatus[] = [
  "ACTIVE",
  "GROUNDED_ACTIVE",
  "GROUNDED_INACTIVE",
  "OUT_OF_SERVICE",
  "MAINTENANCE",
];

export function statusNeedsReason(status: VehicleStatus): boolean {
  return (
    status === "GROUNDED_ACTIVE" ||
    status === "GROUNDED_INACTIVE" ||
    status === "OUT_OF_SERVICE" ||
    status === "MAINTENANCE"
  );
}

/** Every state change should include an explanatory note. */
export function statusNeedsNote(_status: VehicleStatus): boolean {
  return true;
}

import { formatAppDate } from "@/lib/format/date";

export function formatDate(value: string | null): string {
  return formatAppDate(value);
}

export function toDateInputValue(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString().slice(0, 10);
}

export function isInsuranceExpired(value: string | null): boolean {
  if (!value) return false;
  const exp = new Date(value);
  if (Number.isNaN(exp.getTime())) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  exp.setHours(0, 0, 0, 0);
  return exp < today;
}

export function isInsuranceExpiringSoon(value: string | null): boolean {
  if (!value || isInsuranceExpired(value)) return false;

  const exp = new Date(value);
  if (Number.isNaN(exp.getTime())) return false;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  exp.setHours(0, 0, 0, 0);

  const thirtyDaysFromNow = new Date(today);
  thirtyDaysFromNow.setDate(thirtyDaysFromNow.getDate() + 30);

  return exp >= today && exp <= thirtyDaysFromNow;
}

export type VehicleDisplayStatus = {
  label: string;
  className: string;
};

/** Compliance badge — expired/expiring insurance overrides operational status. */
export function getVehicleComplianceStatus(vehicle: {
  status: VehicleStatus;
  insuranceExpiration: string | null;
  isActive: boolean;
}): VehicleDisplayStatus {
  if (isInsuranceExpired(vehicle.insuranceExpiration)) {
    return {
      label: "Non-Compliant",
      className: "bg-red-50 text-red-700",
    };
  }

  if (isInsuranceExpiringSoon(vehicle.insuranceExpiration)) {
    return {
      label: "Expiring Soon",
      className: "bg-yellow-100 text-yellow-800",
    };
  }

  if (!vehicle.isActive) {
    return {
      label: "Deactivated",
      className: "bg-slate-100 text-slate-600",
    };
  }

  switch (vehicle.status) {
    case "GROUNDED_ACTIVE":
      return {
        label: VEHICLE_STATUS_LABELS.GROUNDED_ACTIVE,
        className: "bg-amber-100 text-amber-900",
      };
    case "GROUNDED_INACTIVE":
      return {
        label: VEHICLE_STATUS_LABELS.GROUNDED_INACTIVE,
        className: "bg-orange-100 text-orange-900",
      };
    case "OUT_OF_SERVICE":
      return {
        label: VEHICLE_STATUS_LABELS.OUT_OF_SERVICE,
        className: "bg-slate-100 text-slate-700",
      };
    case "MAINTENANCE":
      return {
        label: VEHICLE_STATUS_LABELS.MAINTENANCE,
        className: "bg-yellow-100 text-yellow-800",
      };
    default:
      return {
        label: VEHICLE_STATUS_LABELS.ACTIVE,
        className: "bg-emerald-50 text-emerald-700",
      };
  }
}

export function serializeVehicle(vehicle: {
  id: string;
  tenantId: string;
  unitNumber: string;
  make: string | null;
  model: string | null;
  year: number | null;
  licensePlate: string | null;
  vin: string;
  status: VehicleStatus;
  statusReason?: string | null;
  statusStartAt?: Date | null;
  statusEndAt?: Date | null;
  onboardedAt?: Date | null;
  offboardedAt?: Date | null;
  vendorName?: string | null;
  insuranceExpiration: Date | null;
  currentMileage?: number | null;
  baselineMileage?: number | null;
  baselineMileageAt?: Date | null;
  lastMileageAt?: Date | null;
  inServiceAt?: Date | null;
  maintenanceProfileId?: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}): VehicleRecord {
  return {
    id: vehicle.id,
    tenantId: vehicle.tenantId,
    unitNumber: vehicle.unitNumber,
    make: vehicle.make,
    model: vehicle.model,
    year: vehicle.year,
    licensePlate: vehicle.licensePlate,
    vin: vehicle.vin,
    status: vehicle.status,
    statusReason: vehicle.statusReason ?? null,
    statusStartAt: vehicle.statusStartAt?.toISOString() ?? null,
    statusEndAt: vehicle.statusEndAt?.toISOString() ?? null,
    onboardedAt: vehicle.onboardedAt?.toISOString() ?? null,
    offboardedAt: vehicle.offboardedAt?.toISOString() ?? null,
    vendorName: vehicle.vendorName ?? null,
    insuranceExpiration: vehicle.insuranceExpiration?.toISOString() ?? null,
    currentMileage: vehicle.currentMileage ?? null,
    baselineMileage: vehicle.baselineMileage ?? null,
    baselineMileageAt: vehicle.baselineMileageAt?.toISOString() ?? null,
    lastMileageAt: vehicle.lastMileageAt?.toISOString() ?? null,
    inServiceAt: vehicle.inServiceAt?.toISOString() ?? null,
    maintenanceProfileId: vehicle.maintenanceProfileId ?? null,
    isActive: vehicle.isActive,
    createdAt: vehicle.createdAt.toISOString(),
    updatedAt: vehicle.updatedAt.toISOString(),
  };
}

export function vehicleToFormValues(vehicle: VehicleRecord): VehicleFormValues {
  const miles =
    vehicle.baselineMileage ?? vehicle.currentMileage;

  return {
    unitNumber: vehicle.unitNumber,
    make: vehicle.make ?? "",
    model: vehicle.model ?? "",
    year: vehicle.year ? String(vehicle.year) : "",
    licensePlate: vehicle.licensePlate ?? "",
    status: vehicle.status,
    statusReason: vehicle.statusReason ?? "",
    statusStartAt: toDateInputValue(vehicle.statusStartAt),
    statusEndAt: toDateInputValue(vehicle.statusEndAt),
    onboardedAt: toDateInputValue(vehicle.onboardedAt),
    offboardedAt: toDateInputValue(vehicle.offboardedAt),
    inServiceAt: toDateInputValue(vehicle.inServiceAt ?? null),
    vendorName: vehicle.vendorName ?? "",
    insuranceExpiration: toDateInputValue(vehicle.insuranceExpiration),
    vin: vehicle.vin,
    maintenanceProfileId: vehicle.maintenanceProfileId ?? "",
    miles: miles != null ? String(miles) : "",
  };
}

/** @deprecated Prefer allocateNextVehicleUnitNumber — kept for rare sync fallbacks. */
export function generateUnitNumber(): string {
  return `OLOG${Date.now().toString().slice(-2)}`.slice(0, 6);
}
