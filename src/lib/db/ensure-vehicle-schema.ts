import { prisma } from "@/lib/prisma";

let vehicleSchemaReady = false;

export function resetVehicleSchemaCache(): void {
  vehicleSchemaReady = false;
}

async function columnExists(table: string, column: string): Promise<boolean> {
  const rows = await prisma.$queryRaw<Array<{ exists: boolean }>>`
    SELECT EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = ${table}
        AND column_name = ${column}
    ) AS "exists"
  `;
  return Boolean(rows[0]?.exists);
}

async function enumValueExists(
  enumName: string,
  enumValue: string
): Promise<boolean> {
  const rows = await prisma.$queryRaw<Array<{ exists: boolean }>>`
    SELECT EXISTS (
      SELECT 1
      FROM pg_enum e
      JOIN pg_type t ON e.enumtypid = t.oid
      WHERE t.typname = ${enumName}
        AND e.enumlabel = ${enumValue}
    ) AS "exists"
  `;
  return Boolean(rows[0]?.exists);
}

async function indexExists(indexName: string): Promise<boolean> {
  const rows = await prisma.$queryRaw<Array<{ exists: boolean }>>`
    SELECT EXISTS (
      SELECT 1
      FROM pg_indexes
      WHERE schemaname = 'public'
        AND indexname = ${indexName}
    ) AS "exists"
  `;
  return Boolean(rows[0]?.exists);
}

async function ensureVehicleStatusValues(): Promise<void> {
  for (const value of ["GROUNDED_ACTIVE", "GROUNDED_INACTIVE"] as const) {
    if (await enumValueExists("VehicleStatus", value)) continue;
    await prisma.$executeRawUnsafe(
      `ALTER TYPE "VehicleStatus" ADD VALUE '${value}';`
    );
  }
}

/**
 * VIN is the durable unique key. Unit numbers may repeat on inactive history;
 * only one *active* vehicle may hold a given OLOG# at a time.
 */
async function ensureVehicleIdentityConstraints(): Promise<void> {
  // Backfill legacy null/blank VINs so we can enforce NOT NULL + uniqueness.
  await prisma.$executeRawUnsafe(`
    UPDATE vehicles
    SET vin = 'LEGACY-' || REPLACE(id::text, '-', '')
    WHERE vin IS NULL OR BTRIM(vin) = '';
  `);

  await prisma.$executeRawUnsafe(`
    ALTER TABLE vehicles
    ALTER COLUMN vin SET NOT NULL;
  `);

  // Drop old unit-number uniqueness (blocked OLOG# reuse after sale/return).
  await prisma.$executeRawUnsafe(`
    ALTER TABLE vehicles
    DROP CONSTRAINT IF EXISTS vehicles_tenant_id_unit_number_key;
  `);
  await prisma.$executeRawUnsafe(`
    DROP INDEX IF EXISTS vehicles_tenant_id_unit_number_key;
  `);

  if (!(await indexExists("vehicles_tenant_id_vin_key"))) {
    await prisma.$executeRawUnsafe(`
      CREATE UNIQUE INDEX vehicles_tenant_id_vin_key
      ON vehicles (tenant_id, vin);
    `);
  }

  if (!(await indexExists("vehicles_tenant_id_unit_number_idx"))) {
    await prisma.$executeRawUnsafe(`
      CREATE INDEX vehicles_tenant_id_unit_number_idx
      ON vehicles (tenant_id, unit_number);
    `);
  }

  // At most one active vehicle per fleet label.
  if (!(await indexExists("vehicles_tenant_active_unit_number_key"))) {
    await prisma.$executeRawUnsafe(`
      CREATE UNIQUE INDEX vehicles_tenant_active_unit_number_key
      ON vehicles (tenant_id, upper(unit_number))
      WHERE is_active = true;
    `);
  }
}

async function ensureVehicleStatusHistoryTable(): Promise<void> {
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS vehicle_status_history (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      vehicle_id UUID NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
      status "VehicleStatus" NOT NULL,
      note TEXT NOT NULL,
      started_at DATE NOT NULL,
      ended_at DATE,
      created_by_id UUID REFERENCES users(id) ON DELETE SET NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS vehicle_status_history_tenant_vehicle_started_idx
    ON vehicle_status_history (tenant_id, vehicle_id, started_at);
  `);

  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS vehicle_status_history_tenant_status_idx
    ON vehicle_status_history (tenant_id, status);
  `);
}

/** Idempotent DDL for vehicle lifecycle / identity fields (Netlify-safe). */
export async function ensureVehicleSchema(): Promise<void> {
  try {
    await ensureVehicleStatusValues();
    await ensureVehicleIdentityConstraints();

    if (vehicleSchemaReady) {
      await ensureVehicleStatusHistoryTable();
      return;
    }

    const [
      hasVendorName,
      hasStatusReason,
      hasStatusStartAt,
      hasStatusEndAt,
      hasOnboardedAt,
      hasOffboardedAt,
    ] = await Promise.all([
      columnExists("vehicles", "vendor_name"),
      columnExists("vehicles", "status_reason"),
      columnExists("vehicles", "status_start_at"),
      columnExists("vehicles", "status_end_at"),
      columnExists("vehicles", "onboarded_at"),
      columnExists("vehicles", "offboarded_at"),
    ]);

    if (!hasVendorName) {
      await prisma.$executeRawUnsafe(`
        ALTER TABLE vehicles
        ADD COLUMN IF NOT EXISTS vendor_name TEXT;
      `);
    }
    if (!hasStatusReason) {
      await prisma.$executeRawUnsafe(`
        ALTER TABLE vehicles
        ADD COLUMN IF NOT EXISTS status_reason TEXT;
      `);
    }
    if (!hasStatusStartAt) {
      await prisma.$executeRawUnsafe(`
        ALTER TABLE vehicles
        ADD COLUMN IF NOT EXISTS status_start_at DATE;
      `);
    }
    if (!hasStatusEndAt) {
      await prisma.$executeRawUnsafe(`
        ALTER TABLE vehicles
        ADD COLUMN IF NOT EXISTS status_end_at DATE;
      `);
    }
    if (!hasOnboardedAt) {
      await prisma.$executeRawUnsafe(`
        ALTER TABLE vehicles
        ADD COLUMN IF NOT EXISTS onboarded_at DATE;
      `);
    }
    if (!hasOffboardedAt) {
      await prisma.$executeRawUnsafe(`
        ALTER TABLE vehicles
        ADD COLUMN IF NOT EXISTS offboarded_at DATE;
      `);
    }

    await ensureVehicleStatusHistoryTable();
    vehicleSchemaReady = true;
  } catch (error) {
    console.error("[ensure-vehicle-schema]", error);
    throw error;
  }
}
