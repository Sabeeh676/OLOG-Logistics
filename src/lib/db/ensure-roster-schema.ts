import { prisma } from "@/lib/prisma";

let rosterSchemaReady = false;

export function resetRosterSchemaCache(): void {
  rosterSchemaReady = false;
}

async function tableExists(table: string): Promise<boolean> {
  const rows = await prisma.$queryRaw<Array<{ exists: boolean }>>`
    SELECT EXISTS (
      SELECT 1
      FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_name = ${table}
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

async function ensureRosterBlockTypeValues(): Promise<void> {
  const values = [
    "STANDARD_PARCEL",
    "BACKUP",
    "TRAINING",
    "TRAINEE_OR",
    "TRAINER_OR",
    "TRAINING_CL",
    "OFF",
    "UNAVAILABLE",
    "DISPATCH",
  ] as const;

  const hasEnum = await enumValueExists("RosterBlockType", "STANDARD_PARCEL");
  if (!hasEnum) {
    await prisma.$executeRawUnsafe(`
      DO $$
      BEGIN
        CREATE TYPE "RosterBlockType" AS ENUM (
          'STANDARD_PARCEL',
          'BACKUP',
          'TRAINING',
          'TRAINEE_OR',
          'TRAINER_OR',
          'TRAINING_CL',
          'OFF',
          'UNAVAILABLE',
          'DISPATCH'
        );
      EXCEPTION
        WHEN duplicate_object THEN NULL;
      END $$;
    `);
    return;
  }

  for (const value of values) {
    const exists = await enumValueExists("RosterBlockType", value);
    if (exists) continue;
    await prisma.$executeRawUnsafe(
      `ALTER TYPE "RosterBlockType" ADD VALUE '${value}';`
    );
  }
}

/** Idempotent DDL for dispatcher roster board (Netlify-safe). */
export async function ensureRosterSchema(): Promise<void> {
  try {
    // Always refresh enum values so new schedule reasons deploy safely.
    await ensureRosterBlockTypeValues();

    if (rosterSchemaReady) {
      return;
    }

    const hasWeekStatus = await enumValueExists("RosterWeekStatus", "DRAFT");
    if (!hasWeekStatus) {
      await prisma.$executeRawUnsafe(`
        DO $$
        BEGIN
          CREATE TYPE "RosterWeekStatus" AS ENUM ('DRAFT', 'PUBLISHED');
        EXCEPTION
          WHEN duplicate_object THEN NULL;
        END $$;
      `);
    }

    const hasWeeks = await tableExists("roster_weeks");
    if (hasWeeks) {
      rosterSchemaReady = true;
      return;
    }

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS roster_weeks (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        week_start DATE NOT NULL,
        status "RosterWeekStatus" NOT NULL DEFAULT 'DRAFT',
        published_at TIMESTAMPTZ,
        published_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (tenant_id, week_start)
      );
    `);

    await prisma.$executeRawUnsafe(`
      CREATE INDEX IF NOT EXISTS roster_weeks_tenant_id_status_idx
        ON roster_weeks (tenant_id, status);
    `);

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS roster_assignments (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        roster_week_id UUID NOT NULL REFERENCES roster_weeks(id) ON DELETE CASCADE,
        employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
        day_of_week INT NOT NULL,
        block_type "RosterBlockType" NOT NULL,
        note TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (roster_week_id, employee_id, day_of_week)
      );
    `);

    await prisma.$executeRawUnsafe(`
      CREATE INDEX IF NOT EXISTS roster_assignments_tenant_id_idx
        ON roster_assignments (tenant_id);
    `);

    await prisma.$executeRawUnsafe(`
      CREATE INDEX IF NOT EXISTS roster_assignments_tenant_id_roster_week_id_idx
        ON roster_assignments (tenant_id, roster_week_id);
    `);

    if (!(await tableExists("roster_weeks"))) {
      throw new Error("Failed to create roster_weeks table.");
    }

    rosterSchemaReady = true;
  } catch (error) {
    console.error("[ensure-roster-schema]", error);
    throw error;
  }
}
