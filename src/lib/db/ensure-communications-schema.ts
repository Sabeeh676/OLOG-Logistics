import { prisma } from "@/lib/prisma";

let communicationsSchemaReady = false;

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

/** Idempotent DDL for group chat policy columns (Netlify-safe). */
export async function ensureCommunicationsSchema(): Promise<void> {
  if (communicationsSchemaReady) {
    return;
  }

  const [hasSystemKey, hasMembersLocked, hasAdminOnlyPost] = await Promise.all([
    columnExists("conversations", "system_key"),
    columnExists("conversations", "members_locked"),
    columnExists("conversations", "admin_only_post"),
  ]);

  if (hasSystemKey && hasMembersLocked && hasAdminOnlyPost) {
    communicationsSchemaReady = true;
    return;
  }

  if (!hasSystemKey) {
    await prisma.$executeRawUnsafe(`
      ALTER TABLE conversations
      ADD COLUMN IF NOT EXISTS system_key TEXT;
    `);
    await prisma.$executeRawUnsafe(`
      CREATE UNIQUE INDEX IF NOT EXISTS conversations_tenant_id_system_key_key
      ON conversations (tenant_id, system_key)
      WHERE system_key IS NOT NULL;
    `);
  }

  if (!hasMembersLocked) {
    await prisma.$executeRawUnsafe(`
      ALTER TABLE conversations
      ADD COLUMN IF NOT EXISTS members_locked BOOLEAN NOT NULL DEFAULT false;
    `);
  }

  if (!hasAdminOnlyPost) {
    await prisma.$executeRawUnsafe(`
      ALTER TABLE conversations
      ADD COLUMN IF NOT EXISTS admin_only_post BOOLEAN NOT NULL DEFAULT false;
    `);
  }

  communicationsSchemaReady = true;
}
