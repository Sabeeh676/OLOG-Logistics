import { prisma } from "@/lib/prisma";

let communicationsSchemaReady = false;
let communicationsSchemaPromise: Promise<void> | null = null;

async function loadCommunicationsColumnFlags(): Promise<{
  hasSystemKey: boolean;
  hasMembersLocked: boolean;
  hasAdminOnlyPost: boolean;
  hasAccentColor: boolean;
}> {
  const rows = await prisma.$queryRaw<Array<{ table_name: string; column_name: string }>>`
    SELECT table_name, column_name
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND (
        (table_name = 'conversations' AND column_name IN ('system_key', 'members_locked', 'admin_only_post'))
        OR (table_name = 'conversation_members' AND column_name = 'accent_color')
      )
  `;

  const present = new Set(rows.map((row) => `${row.table_name}.${row.column_name}`));

  return {
    hasSystemKey: present.has("conversations.system_key"),
    hasMembersLocked: present.has("conversations.members_locked"),
    hasAdminOnlyPost: present.has("conversations.admin_only_post"),
    hasAccentColor: present.has("conversation_members.accent_color"),
  };
}

async function runCommunicationsSchemaMigration(): Promise<void> {
  const { hasSystemKey, hasMembersLocked, hasAdminOnlyPost, hasAccentColor } =
    await loadCommunicationsColumnFlags();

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

  if (!hasAccentColor) {
    await prisma.$executeRawUnsafe(`
      ALTER TABLE conversation_members
      ADD COLUMN IF NOT EXISTS accent_color TEXT;
    `);
  }

  communicationsSchemaReady = true;
}

/** Idempotent DDL for communications policy and chat preference columns (Netlify-safe). */
export async function ensureCommunicationsSchema(): Promise<void> {
  if (communicationsSchemaReady) {
    return;
  }

  if (!communicationsSchemaPromise) {
    communicationsSchemaPromise = runCommunicationsSchemaMigration().finally(() => {
      communicationsSchemaPromise = null;
    });
  }

  await communicationsSchemaPromise;
}
