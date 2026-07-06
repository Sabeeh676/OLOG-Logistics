const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Payload printed on vehicle QR stickers for inspection scans. */
export const VEHICLE_QR_PREFIX = "olog-vehicle:";

export function buildVehicleQrPayload(vehicleId: string): string {
  return `${VEHICLE_QR_PREFIX}${vehicleId}`;
}

export function normalizeVin(value: string): string {
  return value.trim().toUpperCase().replace(/[\s-]/g, "");
}

export function isValidVin(value: string): boolean {
  const vin = normalizeVin(value);
  return vin.length === 17 && /^[A-HJ-NPR-Z0-9]{17}$/.test(vin);
}

export type VehicleScanKind = "vehicle_id" | "vin" | "unit_number" | "unknown";

export function parseVehicleScanValue(raw: string): {
  kind: VehicleScanKind;
  value: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { kind: "unknown", value: "" };
  }

  const lower = trimmed.toLowerCase();
  if (lower.startsWith(VEHICLE_QR_PREFIX)) {
    return { kind: "vehicle_id", value: trimmed.slice(VEHICLE_QR_PREFIX.length).trim() };
  }
  if (lower.startsWith("olog:vehicle:")) {
    return { kind: "vehicle_id", value: trimmed.slice("olog:vehicle:".length).trim() };
  }

  if (UUID_RE.test(trimmed)) {
    return { kind: "vehicle_id", value: trimmed };
  }

  const vin = normalizeVin(trimmed);
  if (isValidVin(vin)) {
    return { kind: "vin", value: vin };
  }

  if (vin.length >= 11 && /^[A-HJ-NPR-Z0-9]+$/.test(vin)) {
    return { kind: "vin", value: vin };
  }

  return { kind: "unit_number", value: trimmed };
}

export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}
