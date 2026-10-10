import { prisma } from "@/lib/prisma";

let amazonPerformanceSchemaReady = false;

export function resetAmazonPerformanceSchemaCache(): void {
  amazonPerformanceSchemaReady = false;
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

export async function ensureAmazonPerformanceSchema(): Promise<void> {
  if (amazonPerformanceSchemaReady) {
    return;
  }

  try {
    if (await tableExists("amazon_performance_snapshots")) {
      amazonPerformanceSchemaReady = true;
      return;
    }

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS amazon_performance_snapshots (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        week_key TEXT NOT NULL,
        week_label TEXT,
        week_start DATE,
        week_end DATE,
        overall_score DOUBLE PRECISION,
        overall_standing TEXT,
        safety_standing TEXT,
        quality_standing TEXT,
        reliability_standing TEXT,
        metrics JSONB NOT NULL DEFAULT '[]'::jsonb,
        source_url TEXT NOT NULL,
        page_title TEXT,
        raw_text TEXT,
        imported_by_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (tenant_id, week_key)
      );
    `);

    await prisma.$executeRawUnsafe(`
      CREATE INDEX IF NOT EXISTS amazon_performance_snapshots_tenant_created_idx
        ON amazon_performance_snapshots (tenant_id, created_at);
    `);

    amazonPerformanceSchemaReady = true;
  } catch (error) {
    console.error("[ensure-amazon-performance-schema]", error);
  }
}
