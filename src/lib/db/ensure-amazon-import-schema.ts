import { prisma } from "@/lib/prisma";

let amazonImportSchemaReady = false;

export function resetAmazonImportSchemaCache(): void {
  amazonImportSchemaReady = false;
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

export async function ensureAmazonImportSchema(): Promise<void> {
  if (amazonImportSchemaReady) {
    return;
  }

  try {
    if (await tableExists("amazon_import_captures")) {
      amazonImportSchemaReady = true;
      return;
    }

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS amazon_import_captures (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        kind TEXT NOT NULL,
        source_url TEXT NOT NULL,
        page_title TEXT,
        summary TEXT NOT NULL,
        item_count INTEGER NOT NULL DEFAULT 0,
        items JSONB NOT NULL DEFAULT '[]'::jsonb,
        raw_text TEXT,
        imported_by_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await prisma.$executeRawUnsafe(`
      CREATE INDEX IF NOT EXISTS amazon_import_captures_tenant_created_idx
        ON amazon_import_captures (tenant_id, created_at);
    `);
    await prisma.$executeRawUnsafe(`
      CREATE INDEX IF NOT EXISTS amazon_import_captures_tenant_kind_created_idx
        ON amazon_import_captures (tenant_id, kind, created_at);
    `);

    amazonImportSchemaReady = true;
  } catch (error) {
    console.error("[ensure-amazon-import-schema]", error);
  }
}
