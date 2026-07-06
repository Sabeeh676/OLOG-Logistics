import { prisma } from "@/lib/prisma";

let authSchemaReady = false;
let authSchemaPromise: Promise<void> | null = null;

async function loadAuthColumnFlags(): Promise<{
  hasMustChangePassword: boolean;
  hasTempPasswordIssuedAt: boolean;
}> {
  const rows = await prisma.$queryRaw<Array<{ column_name: string }>>`
    SELECT column_name
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'users'
      AND column_name IN ('must_change_password', 'temp_password_issued_at')
  `;

  const present = new Set(rows.map((row) => row.column_name));

  return {
    hasMustChangePassword: present.has("must_change_password"),
    hasTempPasswordIssuedAt: present.has("temp_password_issued_at"),
  };
}

async function runAuthSchemaMigration(): Promise<void> {
  const { hasMustChangePassword, hasTempPasswordIssuedAt } =
    await loadAuthColumnFlags();

  if (!hasMustChangePassword) {
    await prisma.$executeRawUnsafe(`
      ALTER TABLE users
      ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT false;
    `);
  }

  if (!hasTempPasswordIssuedAt) {
    await prisma.$executeRawUnsafe(`
      ALTER TABLE users
      ADD COLUMN IF NOT EXISTS temp_password_issued_at TIMESTAMPTZ;
    `);
  }

  authSchemaReady = true;
}

/** Idempotent DDL for SMS temp-password auth columns (Netlify-safe). */
export async function ensureAuthSchema(): Promise<void> {
  if (authSchemaReady) {
    return;
  }

  if (!authSchemaPromise) {
    authSchemaPromise = runAuthSchemaMigration().finally(() => {
      authSchemaPromise = null;
    });
  }

  await authSchemaPromise;
}
