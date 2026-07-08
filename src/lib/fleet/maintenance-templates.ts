export type MaintenanceServiceTemplate = {
  key: string;
  name: string;
  intervalMiles: number;
  sortOrder: number;
};

/** Placeholder PM intervals per make — replace when client shares official sheet. */
const FORD_SCHEDULE: MaintenanceServiceTemplate[] = [
  { key: "oil_change", name: "Oil Change", intervalMiles: 7_500, sortOrder: 1 },
  { key: "tire_rotation", name: "Tire Rotation", intervalMiles: 7_500, sortOrder: 2 },
  { key: "transmission_service", name: "Transmission Service", intervalMiles: 30_000, sortOrder: 3 },
  { key: "coolant_flush", name: "Coolant Flush", intervalMiles: 100_000, sortOrder: 4 },
  { key: "brake_inspection", name: "Brake Inspection", intervalMiles: 15_000, sortOrder: 5 },
];

const RAM_SCHEDULE: MaintenanceServiceTemplate[] = [
  { key: "oil_change", name: "Oil Change", intervalMiles: 10_000, sortOrder: 1 },
  { key: "tire_rotation", name: "Tire Rotation", intervalMiles: 7_500, sortOrder: 2 },
  { key: "transmission_service", name: "Transmission Service", intervalMiles: 60_000, sortOrder: 3 },
  { key: "coolant_flush", name: "Coolant Flush", intervalMiles: 100_000, sortOrder: 4 },
  { key: "brake_inspection", name: "Brake Inspection", intervalMiles: 20_000, sortOrder: 5 },
];

const MERCEDES_SCHEDULE: MaintenanceServiceTemplate[] = [
  { key: "oil_change", name: "Oil Change", intervalMiles: 10_000, sortOrder: 1 },
  { key: "tire_rotation", name: "Tire Rotation", intervalMiles: 10_000, sortOrder: 2 },
  { key: "transmission_service", name: "Transmission Service", intervalMiles: 40_000, sortOrder: 3 },
  { key: "coolant_flush", name: "Coolant Flush", intervalMiles: 150_000, sortOrder: 4 },
  { key: "brake_inspection", name: "Brake Inspection", intervalMiles: 20_000, sortOrder: 5 },
];

const DEFAULT_SCHEDULE: MaintenanceServiceTemplate[] = [
  { key: "oil_change", name: "Oil Change", intervalMiles: 7_500, sortOrder: 1 },
  { key: "tire_rotation", name: "Tire Rotation", intervalMiles: 7_500, sortOrder: 2 },
  { key: "transmission_service", name: "Transmission Service", intervalMiles: 30_000, sortOrder: 3 },
];

const MAKE_SCHEDULES: Record<string, MaintenanceServiceTemplate[]> = {
  ford: FORD_SCHEDULE,
  ram: RAM_SCHEDULE,
  mercedes: MERCEDES_SCHEDULE,
  "mercedes-benz": MERCEDES_SCHEDULE,
};

export const MAINTENANCE_WARNING_MILES = 500;

export function normalizeVehicleMake(make: string | null | undefined): string {
  return (make ?? "").trim().toLowerCase();
}

export function getMaintenanceTemplatesForMake(
  make: string | null | undefined
): MaintenanceServiceTemplate[] {
  const normalized = normalizeVehicleMake(make);
  if (!normalized) return DEFAULT_SCHEDULE;

  for (const [key, schedule] of Object.entries(MAKE_SCHEDULES)) {
    if (normalized === key || normalized.startsWith(`${key} `) || normalized.includes(key)) {
      return schedule;
    }
  }

  return DEFAULT_SCHEDULE;
}

export const SUPPORTED_MAINTENANCE_MAKES = ["Ford", "Ram", "Mercedes"] as const;
