import { ApiError } from "@/lib/api/errors";
import { requireApiSession } from "@/lib/auth/api-auth";
import type { SessionUser } from "@/lib/auth/types";
import { ensureSecurityProfilesSchema } from "@/lib/db/ensure-security-profiles-schema";
import { hasPermission } from "@/lib/security/permissions";
import { resolveUserPermissions } from "@/lib/security/service";
import type { SecurityPermission } from "@/lib/security/permissions";

function isAdminPortalRole(role: SessionUser["role"]): boolean {
  return role === "SYSTEM_ADMIN" || role === "COMPANY_ADMIN";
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
