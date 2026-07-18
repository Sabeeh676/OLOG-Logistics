import { prisma } from "@/lib/prisma";

let navOrderSchemaReady = false;

export function resetNavOrderSchemaCache(): void {
  navOrderSchemaReady = false;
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

/** Idempotent DDL for sidebar nav order (Netlify-safe). */
export async function ensureNavOrderSchema(): Promise<void> {
  if (navOrderSchemaReady) {
    return;
  }

  try {
    const hasColumn = await columnExists("tenant_settings", "nav_order");
    if (hasColumn) {
      navOrderSchemaReady = true;
      return;
    }

    await prisma.$executeRawUnsafe(`
      ALTER TABLE tenant_settings
      ADD COLUMN IF NOT EXISTS nav_order JSONB;
    `);

    navOrderSchemaReady = true;
  } catch (error) {
    console.error("[ensure-nav-order-schema]", error);
  }
}
