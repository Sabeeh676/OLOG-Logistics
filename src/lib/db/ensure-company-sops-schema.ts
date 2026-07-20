import { prisma } from "@/lib/prisma";

let companySopsSchemaReady = false;

export function resetCompanySopsSchemaCache(): void {
  companySopsSchemaReady = false;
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

/** Idempotent DDL for company SOP library (Netlify-safe). */
export async function ensureCompanySopsSchema(): Promise<void> {
  if (companySopsSchemaReady) {
    return;
  }

  try {
    if (await tableExists("company_sops")) {
      companySopsSchemaReady = true;
      return;
    }

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS company_sops (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        uploaded_by_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        description TEXT,
        file_name TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        file_size INTEGER NOT NULL,
        storage_path TEXT NOT NULL,
        is_active BOOLEAN NOT NULL DEFAULT true,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await prisma.$executeRawUnsafe(`
      CREATE INDEX IF NOT EXISTS company_sops_tenant_id_is_active_idx
        ON company_sops (tenant_id, is_active);
    `);

    companySopsSchemaReady = true;
  } catch (error) {
    console.error("[ensure-company-sops-schema]", error);
  }
}
