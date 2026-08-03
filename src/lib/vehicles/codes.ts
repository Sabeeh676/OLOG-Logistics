import type { Prisma } from "@/generated/prisma/client";
import { ApiError } from "@/lib/api/errors";
import { prisma } from "@/lib/prisma";
import { normalizeVin } from "@/lib/vehicles/scan";

/** Vehicle IDs: up to 6 letters/numbers (e.g. OLOG1, OLOG2). */
export const VEHICLE_UNIT_MAX_LENGTH = 6;
export const VEHICLE_UNIT_PREFIX = "OLOG";

const VEHICLE_UNIT_RE = /^[A-Za-z0-9]{1,6}$/;
const OLOG_SEQUENCE_RE = /^OLOG(\d+)$/;

type VehicleCodeClient = Pick<typeof prisma, "$executeRaw" | "vehicle">;

export function normalizeVehicleUnitNumber(code: string): string {
  return code.trim().toUpperCase();
}

export function isValidVehicleUnitNumber(code: string): boolean {
  return VEHICLE_UNIT_RE.test(normalizeVehicleUnitNumber(code));
}

export function assertValidVehicleUnitNumber(code: string): string {
  const normalized = normalizeVehicleUnitNumber(code);
  if (!VEHICLE_UNIT_RE.test(normalized)) {
    throw new ApiError(
      400,
      "Vehicle ID must be 1–6 letters or numbers (e.g. OLOG1, OLOG2)."
    );
  }
  return normalized;
}

async function lockTenantVehicleUnitAllocation(
  tenantId: string,
  tx: VehicleCodeClient
): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`vehicle-unit:${tenantId}`}::text))`;
}

function parseOlogSequence(code: string): number | null {
  const match = normalizeVehicleUnitNumber(code).match(OLOG_SEQUENCE_RE);
  if (!match) return null;
  const value = Number.parseInt(match[1], 10);
  return Number.isFinite(value) ? value : null;
}

/**
 * Ensures a fleet label (OLOG1…) is free among *active* vehicles.
 * Inactive / sold vehicles keep historical labels so OLOG1 can be reused.
 */
export async function assertActiveVehicleUnitNumberAvailable(
  tenantId: string,
  unitNumber: string,
  options?: { excludeVehicleId?: string; tx?: VehicleCodeClient }
): Promise<string> {
  const normalized = assertValidVehicleUnitNumber(unitNumber);
  const db = options?.tx ?? prisma;

  const conflict = await db.vehicle.findFirst({
    where: {
      tenantId,
      isActive: true,
      unitNumber: { equals: normalized, mode: "insensitive" },
      ...(options?.excludeVehicleId ? { id: { not: options.excludeVehicleId } } : {}),
    },
    select: { id: true, unitNumber: true },
  });

  if (conflict) {
    throw new ApiError(
      409,
      `Vehicle ID ${normalized} is already assigned to an active vehicle. Deactivate or offboard that vehicle first, or choose another ID.`
    );
  }

  return normalized;
}

/** VIN uniquely identifies a vehicle record forever (active or inactive). */
export async function assertVehicleVinAvailable(
  tenantId: string,
  vin: string,
  options?: { excludeVehicleId?: string; tx?: VehicleCodeClient }
): Promise<string> {
  const normalized = normalizeVin(vin);
  const db = options?.tx ?? prisma;

  const conflict = await db.vehicle.findFirst({
    where: {
      tenantId,
      vin: { equals: normalized, mode: "insensitive" },
      ...(options?.excludeVehicleId ? { id: { not: options.excludeVehicleId } } : {}),
    },
    select: { id: true, unitNumber: true, isActive: true },
  });

  if (conflict) {
    throw new ApiError(
      409,
      `VIN ${normalized} already exists on vehicle ${conflict.unitNumber}${
        conflict.isActive ? "" : " (inactive)"
      }. VINs cannot be reused — they keep the full vehicle history.`
    );
  }

  return normalized;
}

/**
 * Next free Vehicle ID for a tenant (OLOG1, OLOG2…), max 6 characters.
 * Only active vehicles block a label — sold/returned units free their OLOG#.
 */
export async function allocateNextVehicleUnitNumber(
  tenantId: string,
  tx: VehicleCodeClient | Prisma.TransactionClient = prisma
): Promise<string> {
  await lockTenantVehicleUnitAllocation(tenantId, tx);

  const rows = await tx.vehicle.findMany({
    where: { tenantId, isActive: true },
    select: { unitNumber: true },
  });

  const used = new Set(rows.map((row) => normalizeVehicleUnitNumber(row.unitNumber)));

  let maxSequence = 0;
  for (const row of rows) {
    const sequence = parseOlogSequence(row.unitNumber);
    if (sequence !== null && sequence > maxSequence) {
      maxSequence = sequence;
    }
  }

  let next = maxSequence + 1;
  while (next <= 999_999) {
    const candidate = `${VEHICLE_UNIT_PREFIX}${next}`;
    if (candidate.length > VEHICLE_UNIT_MAX_LENGTH) {
      break;
    }
    if (!used.has(candidate)) {
      return candidate;
    }
    next += 1;
  }

  for (let n = 1; n <= 999_999; n += 1) {
    const candidate = String(n);
    if (candidate.length > VEHICLE_UNIT_MAX_LENGTH) break;
    if (!used.has(candidate)) return candidate;
  }

  throw new ApiError(400, "No free Vehicle IDs left (max 6 characters).");
}
