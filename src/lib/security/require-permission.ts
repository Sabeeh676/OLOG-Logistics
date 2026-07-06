import { ApiError } from "@/lib/api/errors";
import { requireApiSession } from "@/lib/auth/api-auth";
import type { SessionUser } from "@/lib/auth/types";
import { ensureSecurityProfilesSchema } from "@/lib/db/ensure-security-profiles-schema";
import { hasPermission } from "@/lib/security/permissions";
import { resolveUserPermissions } from "@/lib/security/service";
import type { SecurityPermission } from "@/lib/security/permissions";
import { PERMISSION_TO_MODULE } from "@/lib/modules/registry";
import { getTenantEnabledModules } from "@/lib/modules/service";

function isAdminPortalRole(role: SessionUser["role"]): boolean {
  return role === "SYSTEM_ADMIN" || role === "COMPANY_ADMIN";
}

async function assertPermissionsModuleEnabled(
  tenantId: string,
  permissions: SecurityPermission[]
): Promise<void> {
  const modules = await getTenantEnabledModules(tenantId);
  const slugs = new Set(
    permissions
      .map((permission) => PERMISSION_TO_MODULE[permission])
      .filter((slug): slug is NonNullable<typeof slug> => Boolean(slug))
  );

  for (const slug of slugs) {
    if (!modules[slug]) {
      throw new ApiError(
        403,
        "This feature is not enabled for your company. Contact your administrator."
      );
    }
  }
}

export async function requireAnyPermission(
  permissions: SecurityPermission[],
  user?: SessionUser
): Promise<SessionUser> {
  const resolvedUser = user ?? (await requireApiSession()).user;

  if (!resolvedUser.tenantId) {
    throw new ApiError(403, "Tenant context is required.");
  }

  if (isAdminPortalRole(resolvedUser.role)) {
    return resolvedUser;
  }

  await ensureSecurityProfilesSchema();
  await assertPermissionsModuleEnabled(resolvedUser.tenantId, permissions);

  const resolvedPermissions = await resolveUserPermissions({
    tenantId: resolvedUser.tenantId,
    userId: resolvedUser.id,
    portalRole: resolvedUser.role,
    jobRole: resolvedUser.jobRole,
  });

  const allowed = permissions.some((permission) =>
    hasPermission(resolvedPermissions, permission)
  );

  if (!allowed) {
    throw new ApiError(403, "You do not have permission for this action.");
  }

  return resolvedUser;
}

export async function requirePermission(
  permission: SecurityPermission,
  user?: SessionUser
): Promise<SessionUser> {
  const resolvedUser = user ?? (await requireApiSession()).user;

  if (!resolvedUser.tenantId) {
    throw new ApiError(403, "Tenant context is required.");
  }

  if (isAdminPortalRole(resolvedUser.role)) {
    return resolvedUser;
  }

  await ensureSecurityProfilesSchema();
  await assertPermissionsModuleEnabled(resolvedUser.tenantId, [permission]);

  const permissions = await resolveUserPermissions({
    tenantId: resolvedUser.tenantId,
    userId: resolvedUser.id,
    portalRole: resolvedUser.role,
    jobRole: resolvedUser.jobRole,
  });

  if (!hasPermission(permissions, permission)) {
    throw new ApiError(403, "You do not have permission for this action.");
  }

  return resolvedUser;
}

export async function getSessionPermissions(
  user: SessionUser
): Promise<Record<SecurityPermission, boolean>> {
  if (!user.tenantId) {
    throw new ApiError(403, "Tenant context is required.");
  }

  return resolveUserPermissions({
    tenantId: user.tenantId,
    userId: user.id,
    portalRole: user.role,
    jobRole: user.jobRole,
  });
}

/** Check a permission for scoping (own vs team data) after route-level auth. */
export async function sessionHasPermission(
  user: SessionUser,
  permission: SecurityPermission
): Promise<boolean> {
  if (isAdminPortalRole(user.role)) {
    return true;
  }

  const permissions =
    user.permissions ?? (await getSessionPermissions(user));
  return hasPermission(permissions, permission);
}
