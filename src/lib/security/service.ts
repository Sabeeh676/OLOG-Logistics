import { prisma, withPrismaRetry } from "@/lib/prisma";
import { withTenant } from "@/lib/tenant/constants";
import type { UserRole } from "@/lib/auth/types";
import { ensureSecurityProfilesSchema } from "@/lib/db/ensure-security-profiles-schema";
import type { Prisma } from "@/generated/prisma/client";
import {
  defaultPermissionsForRole,
  mergePermissionMaps,
  parsePermissionMap,
  type SecurityPermissionMap,
  type WorkforceRoleSlug,
  WORKFORCE_ROLE_SLUGS,
} from "@/lib/security/permissions";

export type SecurityProfileRecord = {
  roleSlug: WorkforceRoleSlug;
  permissions: SecurityPermissionMap;
  isSystem: boolean;
};

function isAdminPortalRole(role: UserRole): boolean {
  return role === "SYSTEM_ADMIN" || role === "COMPANY_ADMIN";
}

function permissionsToJson(
  permissions: SecurityPermissionMap
): Prisma.InputJsonValue {
  return permissions as Prisma.InputJsonValue;
}

function defaultProfileRecords(): SecurityProfileRecord[] {
  return WORKFORCE_ROLE_SLUGS.map((roleSlug) => ({
    roleSlug,
    permissions: defaultPermissionsForRole(roleSlug),
    isSystem: true,
  }));
}

export async function ensureDefaultSecurityProfiles(
  tenantId: string
): Promise<void> {
  try {
    await ensureSecurityProfilesSchema();
  } catch (error) {
    console.error("[security] ensureDefaultSecurityProfiles schema skipped:", error);
    return;
  }

  for (const roleSlug of WORKFORCE_ROLE_SLUGS) {
    await withPrismaRetry(() =>
      prisma.securityProfile.upsert({
        where: { tenantId_roleSlug: { tenantId, roleSlug } },
        create: withTenant(tenantId, {
          roleSlug,
          permissions: permissionsToJson(defaultPermissionsForRole(roleSlug)),
        }),
        update: {},
      })
    );
  }
}

export async function listSecurityProfiles(
  tenantId: string
): Promise<SecurityProfileRecord[]> {
  try {
    await ensureDefaultSecurityProfiles(tenantId);

    const rows = await withPrismaRetry(() =>
      prisma.securityProfile.findMany({
        where: { tenantId },
        orderBy: { roleSlug: "asc" },
      })
    );

    if (rows.length === 0) {
      return defaultProfileRecords();
    }

    return rows.map((row) => ({
      roleSlug: row.roleSlug as WorkforceRoleSlug,
      permissions: parsePermissionMap(row.permissions),
      isSystem: true,
    }));
  } catch (error) {
    console.error("[security] listSecurityProfiles fallback:", error);
    return defaultProfileRecords();
  }
}

export async function updateSecurityProfile(
  tenantId: string,
  roleSlug: WorkforceRoleSlug,
  permissions: SecurityPermissionMap
): Promise<SecurityProfileRecord> {
  if (roleSlug === "ADMIN") {
    throw new Error("The admin security profile cannot be modified.");
  }

  await ensureDefaultSecurityProfiles(tenantId);

  const row = await withPrismaRetry(() =>
    prisma.securityProfile.update({
      where: { tenantId_roleSlug: { tenantId, roleSlug } },
      data: { permissions: permissionsToJson(permissions) },
    })
  );

  return {
    roleSlug: row.roleSlug as WorkforceRoleSlug,
    permissions: parsePermissionMap(row.permissions),
    isSystem: true,
  };
}

export async function listUserWorkforceRoles(
  tenantId: string,
  userId: string
): Promise<WorkforceRoleSlug[]> {
  await ensureSecurityProfilesSchema();

  const rows = await withPrismaRetry(() =>
    prisma.userWorkforceRole.findMany({
      where: { tenantId, userId },
      select: { roleSlug: true },
      orderBy: { roleSlug: "asc" },
    })
  );

  return rows.map((row) => row.roleSlug as WorkforceRoleSlug);
}

export async function setUserWorkforceRoles(
  tenantId: string,
  userId: string,
  roleSlugs: WorkforceRoleSlug[]
): Promise<WorkforceRoleSlug[]> {
  await ensureSecurityProfilesSchema();

  const unique = [...new Set(roleSlugs)].filter((slug) => slug !== "ADMIN");

  await withPrismaRetry(() =>
    prisma.$transaction(async (tx) => {
      await tx.userWorkforceRole.deleteMany({
        where: { tenantId, userId },
      });

      for (const roleSlug of unique) {
        await tx.userWorkforceRole.create({
          data: withTenant(tenantId, {
            userId,
            roleSlug,
          }),
        });
      }
    })
  );

  return unique;
}

/** Legacy + explicit assignments → workforce role slugs for permission union. */
export async function resolveUserWorkforceRoles(input: {
  tenantId: string;
  userId: string;
  portalRole: UserRole;
  jobRole?: string | null;
}): Promise<WorkforceRoleSlug[]> {
  if (isAdminPortalRole(input.portalRole)) {
    return ["ADMIN"];
  }

  await ensureSecurityProfilesSchema();

  try {
    const assigned = await listUserWorkforceRoles(input.tenantId, input.userId);
    if (assigned.length > 0) {
      return assigned;
    }
  } catch (error) {
    console.error("[security] listUserWorkforceRoles fallback:", error);
  }

  if (input.portalRole === "SUPERVISOR") {
    return ["SUPERVISOR"];
  }

  if (input.jobRole === "DISPATCHER") {
    return ["DRIVER", "DISPATCHER"];
  }

  return ["DRIVER"];
}

export async function resolveUserPermissions(input: {
  tenantId: string;
  userId: string;
  portalRole: UserRole;
  jobRole?: string | null;
}): Promise<SecurityPermissionMap> {
  if (isAdminPortalRole(input.portalRole)) {
    return defaultPermissionsForRole("ADMIN");
  }

  try {
    await ensureDefaultSecurityProfiles(input.tenantId);

    const roleSlugs = await resolveUserWorkforceRoles(input);
    const profiles = await withPrismaRetry(() =>
      prisma.securityProfile.findMany({
        where: {
          tenantId: input.tenantId,
          roleSlug: { in: roleSlugs },
        },
      })
    );

    if (profiles.length === 0) {
      return mergePermissionMaps(
        roleSlugs.map((roleSlug) => defaultPermissionsForRole(roleSlug))
      );
    }

    const maps = profiles.map((profile) =>
      parsePermissionMap(profile.permissions)
    );

    return mergePermissionMaps(maps);
  } catch (error) {
    console.error("[security] resolveUserPermissions fallback:", error);
    const roleSlugs = await resolveUserWorkforceRoles(input);
    return mergePermissionMaps(
      roleSlugs.map((roleSlug) => defaultPermissionsForRole(roleSlug))
    );
  }
}
