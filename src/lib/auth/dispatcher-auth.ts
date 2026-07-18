import { ApiError } from "@/lib/api/errors";
import { requireApiSession } from "@/lib/auth/api-auth";
import {
  isCoordinatorUser,
  type SchedulableJobRoleSlug,
} from "@/lib/auth/dispatcher-utils";
import type { AuthSession } from "@/lib/auth/types";
import type { SessionUser } from "@/lib/auth/types";
import { ensureSecurityProfilesSchema } from "@/lib/db/ensure-security-profiles-schema";
import { getTenantEnabledModules } from "@/lib/modules/service";
import { getTenantNavOrder } from "@/lib/tenant-settings/service";
import { prisma } from "@/lib/prisma";
import {
  resolveUserPermissions,
  resolveUserWorkforceRoles,
} from "@/lib/security/service";
import { defaultPermissionsForRole, hasPermission } from "@/lib/security/permissions";
import type { SecurityPermission } from "@/lib/security/permissions";

export {
  isCoordinatorPortalRole,
  isCoordinatorUser,
  isDispatcherJobRole,
  type SchedulableJobRoleSlug,
} from "@/lib/auth/dispatcher-utils";

export async function enrichSessionUser(user: SessionUser): Promise<SessionUser> {
  let enriched = user;

  if (!user.employeeId || user.jobRole === undefined) {
    if (user.tenantId) {
      const employee = await prisma.employee.findFirst({
        where: { userId: user.id, tenantId: user.tenantId },
        select: { id: true, jobRole: true },
      });

      enriched = {
        ...enriched,
        employeeId: employee?.id ?? user.employeeId ?? null,
        jobRole:
          (employee?.jobRole as SchedulableJobRoleSlug | null) ?? user.jobRole ?? null,
      };
    } else {
      enriched = {
        ...enriched,
        employeeId: user.employeeId ?? null,
        jobRole: user.jobRole ?? null,
      };
    }
  }

  if (!user.tenantId) {
    return enriched;
  }

  const [enabledModules, navOrder] = await Promise.all([
    getTenantEnabledModules(user.tenantId),
    getTenantNavOrder(user.tenantId),
  ]);

  if (enriched.role === "SYSTEM_ADMIN" || enriched.role === "COMPANY_ADMIN") {
    return {
      ...enriched,
      workforceRoles: ["ADMIN"],
      permissions: defaultPermissionsForRole("ADMIN"),
      enabledModules,
      navOrder,
    };
  }

  try {
    await ensureSecurityProfilesSchema();
    const [workforceRoles, permissions] = await Promise.all([
      resolveUserWorkforceRoles({
        tenantId: user.tenantId,
        userId: user.id,
        portalRole: enriched.role,
        jobRole: enriched.jobRole,
      }),
      resolveUserPermissions({
        tenantId: user.tenantId,
        userId: user.id,
        portalRole: enriched.role,
        jobRole: enriched.jobRole,
      }),
    ]);

    return {
      ...enriched,
      workforceRoles,
      permissions,
      enabledModules,
      navOrder,
    };
  } catch {
    return { ...enriched, enabledModules, navOrder };
  }
}

export async function requireCoordinatorSession(): Promise<AuthSession> {
  const session = await requireApiSession();
  const user = await enrichSessionUser(session.user);

  if (user.permissions) {
    const allowed =
      hasPermission(user.permissions, "scheduling.manage") ||
      hasPermission(user.permissions, "dispatch.manage");

    if (!allowed) {
      throw new ApiError(
        403,
        "You do not have permission for coordinator scheduling or dispatch actions."
      );
    }

    return { ...session, user };
  }

  if (!isCoordinatorUser(user)) {
    throw new ApiError(
      403,
      "You do not have permission for coordinator scheduling or dispatch actions."
    );
  }

  return { ...session, user };
}

export async function userCan(
  user: SessionUser,
  permission: SecurityPermission
): Promise<boolean> {
  if (user.permissions) {
    return hasPermission(user.permissions, permission);
  }

  if (!user.tenantId) {
    return false;
  }

  const permissions = await resolveUserPermissions({
    tenantId: user.tenantId,
    userId: user.id,
    portalRole: user.role,
    jobRole: user.jobRole,
  });

  return hasPermission(permissions, permission);
}
