import { prisma } from "@/lib/prisma";

let workforceSchemaReady = false;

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

/**
 * Idempotent DDL for workforce scheduling fields added after initial deploy.
 * Safe to call on every scheduling page load when db push was not run yet.
 */
export async function ensureWorkforceSchedulingSchema(): Promise<void> {
  if (workforceSchemaReady) {
    return;
  }

  const [
    hasJobRole,
    hasCommentsEnabled,
    hasAckTable,
    hasShiftWorkStatus,
    hasShiftPublishedAt,
    hasShiftWorkScheduleId,
    hasWorkScheduleTimeZone,
    hasWorkScheduleShiftType,
    hasShiftShiftType,
    hasInspectionSignals,
  ] = await Promise.all([
    columnExists("employees", "job_role"),
    columnExists("announcements", "comments_enabled"),
    tableExists("scheduling_compliance_acknowledgments"),
    columnExists("shifts", "employee_work_status"),
    columnExists("shifts", "published_at"),
    columnExists("shifts", "work_schedule_id"),
    columnExists("employee_work_schedules", "time_zone"),
    columnExists("employee_work_schedules", "shift_type"),
    columnExists("shifts", "shift_type"),
    columnExists("vehicle_inspections", "signals_ok"),
  ]);

  if (
    hasJobRole &&
    hasCommentsEnabled &&
    hasAckTable &&
    hasShiftWorkStatus &&
    hasShiftPublishedAt &&
    hasShiftWorkScheduleId &&
    hasWorkScheduleTimeZone &&
    hasWorkScheduleShiftType &&
    hasShiftShiftType &&
    hasInspectionSignals
  ) {
    workforceSchemaReady = true;
    return;
  }

  if (!hasJobRole) {
    await prisma.$executeRawUnsafe(`
      DO $$
      BEGIN
        CREATE TYPE "SchedulableJobRole" AS ENUM ('DRIVER', 'LEAD_DRIVER', 'DISPATCHER');
      EXCEPTION
        WHEN duplicate_object THEN NULL;
      END $$;
    `);
    await prisma.$executeRawUnsafe(`
      ALTER TABLE employees
      ADD COLUMN IF NOT EXISTS job_role "SchedulableJobRole";
    `);
  }

  if (!hasCommentsEnabled) {
    await prisma.$executeRawUnsafe(`
      ALTER TABLE announcements
      ADD COLUMN IF NOT EXISTS comments_enabled BOOLEAN NOT NULL DEFAULT true;
    `);
  }

  if (!hasAckTable) {
    await prisma.$executeRawUnsafe(`
      DO $$
      BEGIN
        CREATE TYPE "SchedulingAcknowledgmentType" AS ENUM ('OVER_40_HOURS', 'OVER_4_DAYS_IN_WEEK');
      EXCEPTION
        WHEN duplicate_object THEN NULL;
      END $$;
    `);
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS scheduling_compliance_acknowledgments (
        id UUID PRIMARY KEY,
        tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
        shift_id UUID,
        acknowledgment_type "SchedulingAcknowledgmentType" NOT NULL,
        payday_week_start DATE NOT NULL,
        acknowledged_by_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        details JSONB,
        acknowledged_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
    await prisma.$executeRawUnsafe(`
      CREATE INDEX IF NOT EXISTS scheduling_compliance_acknowledgments_tenant_employee_week_idx
      ON scheduling_compliance_acknowledgments (tenant_id, employee_id, payday_week_start);
    `);
  }

  if (!hasShiftWorkStatus || !hasShiftPublishedAt || !hasShiftWorkScheduleId) {
    await prisma.$executeRawUnsafe(`
      DO $$
      BEGIN
        CREATE TYPE "EmployeeWorkStatus" AS ENUM (
          'PENDING',
          'ACKNOWLEDGED',
          'IN_PROGRESS',
          'COMPLETED',
          'UNABLE'
        );
      EXCEPTION
        WHEN duplicate_object THEN NULL;
      END $$;
    `);

    if (!hasShiftWorkStatus) {
      await prisma.$executeRawUnsafe(`
        ALTER TABLE shifts
        ADD COLUMN IF NOT EXISTS employee_work_status "EmployeeWorkStatus" NOT NULL DEFAULT 'PENDING';
      `);
    }

    if (!hasShiftPublishedAt) {
      await prisma.$executeRawUnsafe(`
        ALTER TABLE shifts
        ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ;
      `);
      await prisma.$executeRawUnsafe(`
        ALTER TABLE shifts
        ADD COLUMN IF NOT EXISTS published_by_user_id UUID;
      `);
      await prisma.$executeRawUnsafe(`
        ALTER TABLE shifts
        ADD COLUMN IF NOT EXISTS missed_clock_in_notified_at TIMESTAMPTZ;
      `);
    }

    if (!hasShiftWorkScheduleId) {
      await prisma.$executeRawUnsafe(`
        ALTER TABLE shifts
        ADD COLUMN IF NOT EXISTS work_schedule_id UUID;
      `);
    }
  }

  if (!hasWorkScheduleTimeZone) {
    await prisma.$executeRawUnsafe(`
      ALTER TABLE employee_work_schedules
      ADD COLUMN IF NOT EXISTS time_zone TEXT;
    `);
  }

  if (!hasWorkScheduleShiftType || !hasShiftShiftType) {
    // Reuse roster block enum so permanent schedules / weekly shifts share types.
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

    if (!hasWorkScheduleShiftType) {
      await prisma.$executeRawUnsafe(`
        ALTER TABLE employee_work_schedules
        ADD COLUMN IF NOT EXISTS shift_type "RosterBlockType" NOT NULL DEFAULT 'STANDARD_PARCEL';
      `);
    }
    if (!hasShiftShiftType) {
      await prisma.$executeRawUnsafe(`
        ALTER TABLE shifts
        ADD COLUMN IF NOT EXISTS shift_type "RosterBlockType" NOT NULL DEFAULT 'STANDARD_PARCEL';
      `);
    }
  }

  if (!hasInspectionSignals) {
    await prisma.$executeRawUnsafe(`
      ALTER TABLE vehicle_inspections
      ADD COLUMN IF NOT EXISTS signals_ok BOOLEAN;
    `);
    await prisma.$executeRawUnsafe(`
      ALTER TABLE vehicle_inspections
      ADD COLUMN IF NOT EXISTS seatbelt_ok BOOLEAN;
    `);
    await prisma.$executeRawUnsafe(`
      ALTER TABLE vehicle_inspections
      ADD COLUMN IF NOT EXISTS wipers_ok BOOLEAN;
    `);
    await prisma.$executeRawUnsafe(`
      ALTER TABLE vehicle_inspections
      ADD COLUMN IF NOT EXISTS rear_camera_ok BOOLEAN;
    `);
    await prisma.$executeRawUnsafe(`
      ALTER TABLE vehicle_inspections
      ADD COLUMN IF NOT EXISTS doors_ok BOOLEAN;
    `);
    await prisma.$executeRawUnsafe(`
      ALTER TABLE vehicle_inspections
      ADD COLUMN IF NOT EXISTS gas_full_ok BOOLEAN;
    `);
    await prisma.$executeRawUnsafe(`
      ALTER TABLE vehicle_inspections
      ADD COLUMN IF NOT EXISTS dash_lights_on BOOLEAN;
    `);
    await prisma.$executeRawUnsafe(`
      ALTER TABLE vehicle_inspections
      ADD COLUMN IF NOT EXISTS dash_lights_notes TEXT;
    `);
  }

  workforceSchemaReady = true;
}
