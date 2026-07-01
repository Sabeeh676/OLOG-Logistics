import { prisma } from "@/lib/prisma";

let dispatchRouteSchemaReady = false;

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

/** Idempotent DDL for dispatch schedule columns on routes (Netlify-safe). */
export async function ensureDispatchRouteSchema(): Promise<void> {
  if (dispatchRouteSchemaReady) {
    return;
  }

  const [hasStart, hasEnd, hasShiftId] = await Promise.all([
    columnExists("routes", "scheduled_start_at"),
    columnExists("routes", "scheduled_end_at"),
    columnExists("routes", "shift_id"),
  ]);

  if (hasStart && hasEnd && hasShiftId) {
    dispatchRouteSchemaReady = true;
    return;
  }

  if (!hasStart) {
    await prisma.$executeRawUnsafe(`
      ALTER TABLE routes
      ADD COLUMN IF NOT EXISTS scheduled_start_at TIMESTAMPTZ;
    `);
  }

  if (!hasEnd) {
    await prisma.$executeRawUnsafe(`
      ALTER TABLE routes
      ADD COLUMN IF NOT EXISTS scheduled_end_at TIMESTAMPTZ;
    `);
  }

  if (!hasShiftId) {
    await prisma.$executeRawUnsafe(`
      ALTER TABLE routes
      ADD COLUMN IF NOT EXISTS shift_id UUID UNIQUE REFERENCES shifts(id) ON DELETE SET NULL;
    `);
  }

  dispatchRouteSchemaReady = true;
}
