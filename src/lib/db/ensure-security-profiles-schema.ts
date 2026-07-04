import { prisma } from "@/lib/prisma";

let securityProfilesSchemaReady = false;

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

async function enumExists(typeName: string): Promise<boolean> {
  const rows = await prisma.$queryRaw<Array<{ exists: boolean }>>`
    SELECT EXISTS (
      SELECT 1
      FROM pg_type
      WHERE typname = ${typeName}
    ) AS "exists"
  `;
  return Boolean(rows[0]?.exists);
}

/** Idempotent DDL for security profiles (Netlify-safe). */
export async function ensureSecurityProfilesSchema(): Promise<void> {
  if (securityProfilesSchemaReady) {
    return;
  }

  try {
    const [hasEnum, hasProfiles, hasAssignments] = await Promise.all([
      enumExists("WorkforceRoleSlug"),
      tableExists("security_profiles"),
      tableExists("user_workforce_roles"),
    ]);

    if (hasEnum && hasProfiles && hasAssignments) {
      securityProfilesSchemaReady = true;
      return;
    }

    if (!hasEnum) {
      await prisma.$executeRawUnsafe(`
        DO $$
        BEGIN
          CREATE TYPE "WorkforceRoleSlug" AS ENUM ('ADMIN', 'SUPERVISOR', 'DISPATCHER', 'DRIVER');
        EXCEPTION
          WHEN duplicate_object THEN NULL;
        END $$;
      `);
    }

    if (!hasProfiles) {
      await prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS security_profiles (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
          role_slug "WorkforceRoleSlug" NOT NULL,
          permissions JSONB NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          UNIQUE (tenant_id, role_slug)
        );
      `);

      await prisma.$executeRawUnsafe(`
        CREATE INDEX IF NOT EXISTS security_profiles_tenant_id_idx
        ON security_profiles (tenant_id);
      `);
    }

    if (!hasAssignments) {
      await prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS user_workforce_roles (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
          user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          role_slug "WorkforceRoleSlug" NOT NULL,
          assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          UNIQUE (tenant_id, user_id, role_slug)
        );
      `);

      await prisma.$executeRawUnsafe(`
        CREATE INDEX IF NOT EXISTS user_workforce_roles_tenant_user_idx
        ON user_workforce_roles (tenant_id, user_id);
      `);
    }

    securityProfilesSchemaReady = true;
  } catch (error) {
    securityProfilesSchemaReady = false;
    throw error;
  }
}

/** Clears cached schema flag (e.g. after Prisma client recreation). */
export function resetSecurityProfilesSchemaCache(): void {
  securityProfilesSchemaReady = false;
}
