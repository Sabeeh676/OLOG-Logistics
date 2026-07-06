import { prisma } from "@/lib/prisma";
import {
  isUuid,
  normalizeVin,
  parseVehicleScanValue,
} from "@/lib/vehicles/scan";

type LookupOptions = {
  activeOnly?: boolean;
};

export async function lookupVehicleByScan(
  tenantId: string,
  raw: string,
  options: LookupOptions = { activeOnly: true }
) {
  const parsed = parseVehicleScanValue(raw);
  const baseWhere = {
    tenantId,
    ...(options.activeOnly ? { isActive: true } : {}),
  };

  if (parsed.kind === "vehicle_id" && isUuid(parsed.value)) {
    return prisma.vehicle.findFirst({
      where: { ...baseWhere, id: parsed.value },
    });
  }

  if (parsed.kind === "vin") {
    const exact = await prisma.vehicle.findFirst({
      where: {
        ...baseWhere,
        vin: { equals: parsed.value, mode: "insensitive" },
      },
    });
    if (exact) return exact;

    if (parsed.value.length === 17) {
      return prisma.vehicle.findFirst({
        where: {
          ...baseWhere,
          vin: { contains: parsed.value, mode: "insensitive" },
        },
      });
    }

    return prisma.vehicle.findFirst({
      where: {
        ...baseWhere,
        vin: { startsWith: parsed.value, mode: "insensitive" },
      },
    });
  }

  if (parsed.kind === "unit_number") {
    return prisma.vehicle.findFirst({
      where: {
        ...baseWhere,
        unitNumber: { equals: parsed.value, mode: "insensitive" },
      },
    });
  }

  const vin = normalizeVin(raw);
  if (vin.length >= 11) {
    return prisma.vehicle.findFirst({
      where: {
        ...baseWhere,
        vin: { equals: vin, mode: "insensitive" },
      },
    });
  }

  return null;
}
