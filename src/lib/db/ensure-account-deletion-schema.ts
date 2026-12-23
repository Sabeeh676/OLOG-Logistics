import { prisma } from "@/lib/prisma";

let accountDeletionSchemaReady = false;

export function resetAccountDeletionSchemaCache(): void {
  accountDeletionSchemaReady = false;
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

/** Idempotent DDL for mobile account deletion request queue. */
export async function ensureAccountDeletionSchema(): Promise<void> {
  if (accountDeletionSchemaReady) {
    return;
  }

  try {
    const hasTable = await tableExists("account_deletion_requests");
    if (hasTable) {
      accountDeletionSchemaReady = true;
      return;
    }

    await prisma.$executeRawUnsafe(`
      DO $$
      BEGIN
        CREATE TYPE "AccountDeletionRequestStatus" AS ENUM ('PENDING', 'COMPLETED');
      EXCEPTION
        WHEN duplicate_object THEN NULL;
      END $$;
    `);

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS account_deletion_requests (
        id UUID PRIMARY KEY,
        tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        employee_id UUID REFERENCES employees(id) ON DELETE SET NULL,
        status "AccountDeletionRequestStatus" NOT NULL DEFAULT 'PENDING',
        requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        completed_at TIMESTAMPTZ,
        completed_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL
      );
    `);

    await prisma.$executeRawUnsafe(`
      CREATE INDEX IF NOT EXISTS account_deletion_requests_tenant_status_idx
      ON account_deletion_requests (tenant_id, status);
    `);
    await prisma.$executeRawUnsafe(`
      CREATE INDEX IF NOT EXISTS account_deletion_requests_tenant_user_idx
      ON account_deletion_requests (tenant_id, user_id);
    `);
    await prisma.$executeRawUnsafe(`
      CREATE INDEX IF NOT EXISTS account_deletion_requests_tenant_requested_at_idx
      ON account_deletion_requests (tenant_id, requested_at);
    `);

    accountDeletionSchemaReady = true;
  } catch (error) {
    console.error("[ensure-account-deletion-schema]", error);
  }
}