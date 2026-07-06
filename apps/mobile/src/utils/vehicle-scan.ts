type ScannableVehicle = {
  id: string;
  unitNumber: string;
  vin?: string | null;
};

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function normalizeVin(value: string): string {
  return value.trim().toUpperCase().replace(/[\s-]/g, "");
}

export function matchVehicleIdFromScan(
  vehicles: ScannableVehicle[],
  raw: string
): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const lower = trimmed.toLowerCase();
  if (lower.startsWith("olog-vehicle:")) {
    const id = trimmed.slice("olog-vehicle:".length).trim();
    return vehicles.some((vehicle) => vehicle.id === id) ? id : id;
  }
  if (lower.startsWith("olog:vehicle:")) {
    const id = trimmed.slice("olog:vehicle:".length).trim();
    return vehicles.some((vehicle) => vehicle.id === id) ? id : id;
  }

  if (UUID_RE.test(trimmed)) {
    return vehicles.find((vehicle) => vehicle.id === trimmed)?.id ?? trimmed;
  }

  const vin = normalizeVin(trimmed);
  if (vin.length >= 11) {
    const byVin = vehicles.find((vehicle) => {
      if (!vehicle.vin) return false;
      const stored = normalizeVin(vehicle.vin);
      return stored === vin || stored.startsWith(vin) || vin.startsWith(stored);
    });
    if (byVin) return byVin.id;
  }

  const byUnit = vehicles.find(
    (vehicle) => vehicle.unitNumber.toLowerCase() === trimmed.toLowerCase()
  );
  return byUnit?.id ?? null;
}
