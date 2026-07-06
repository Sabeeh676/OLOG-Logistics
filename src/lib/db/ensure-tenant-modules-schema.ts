import { prisma } from "@/lib/prisma";

let tenantModulesSchemaReady = false;

export function resetTenantModulesSchemaCache(): void {
  tenantModulesSchemaReady = false;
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

/** Idempotent DDL for tenant module toggles (Netlify-safe). */
export async function ensureTenantModulesSchema(): Promise<void> {
  if (tenantModulesSchemaReady) {
    return;
  }

  try {
    const hasColumn = await columnExists("tenant_settings", "enabled_modules");
    if (hasColumn) {
      tenantModulesSchemaReady = true;
      return;
    }

    await prisma.$executeRawUnsafe(`
      ALTER TABLE tenant_settings
      ADD COLUMN IF NOT EXISTS enabled_modules JSONB;
    `);

    tenantModulesSchemaReady = true;
  } catch (error) {
    console.error("[ensure-tenant-modules-schema]", error);
  }
}
