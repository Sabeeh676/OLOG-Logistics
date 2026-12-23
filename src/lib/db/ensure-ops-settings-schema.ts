import { prisma } from "@/lib/prisma";

let opsSettingsSchemaReady = false;

export function resetOpsSettingsSchemaCache(): void {
  opsSettingsSchemaReady = false;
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

/** Idempotent DDL for DriveIQ-style ops settings JSON (Netlify-safe). */
export async function ensureOpsSettingsSchema(): Promise<void> {
  if (opsSettingsSchemaReady) {
    return;
  }

  try {
    const hasColumn = await columnExists("tenant_settings", "ops_settings");
    if (hasColumn) {
      opsSettingsSchemaReady = true;
      return;
    }

    await prisma.$executeRawUnsafe(`
      ALTER TABLE tenant_settings
      ADD COLUMN IF NOT EXISTS ops_settings JSONB;
    `);

    opsSettingsSchemaReady = true;
  } catch (error) {
    console.error("[ensure-ops-settings-schema]", error);
  }
}