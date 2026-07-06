import type { AccountStatus } from "@/lib/employees/account-status";
import { resolveAccountStatus } from "@/lib/employees/account-status";
import { prisma } from "@/lib/prisma";

export type PortalUserSnapshot = {
  id: string;
  passwordHash: string | null;
  mustChangePassword?: boolean;
  lastLoginAt?: Date | null;
};

export type EmployeePortalSource = {
  id: string;
  tenantId: string;
  email: string;
  userId: string | null;
  user?: PortalUserSnapshot | null;
};

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Resolves the portal user for an employee (linked user, userId, or email match). */
export function resolvePortalUserFromMaps(
  employee: EmployeePortalSource,
  usersById: Map<string, PortalUserSnapshot>,
  usersByEmail: Map<string, PortalUserSnapshot>
): PortalUserSnapshot | null {
  if (employee.user) {
    return employee.user;
  }

  if (employee.userId) {
    const byId = usersById.get(employee.userId);
    if (byId) return byId;
  }

  return usersByEmail.get(normalizeEmail(employee.email)) ?? null;
}

export async function loadTenantPortalUserMaps(tenantId: string): Promise<{
  usersById: Map<string, PortalUserSnapshot>;
  usersByEmail: Map<string, PortalUserSnapshot>;
}> {
  const users = await prisma.user.findMany({
    where: { tenantId },
    select: {
      id: true,
      email: true,
      passwordHash: true,
      mustChangePassword: true,
      lastLoginAt: true,
    },
  });

  const usersById = new Map<string, PortalUserSnapshot>();
  const usersByEmail = new Map<string, PortalUserSnapshot>();

  for (const user of users) {
    const snapshot: PortalUserSnapshot = {
      id: user.id,
      passwordHash: user.passwordHash,
      mustChangePassword: user.mustChangePassword,
      lastLoginAt: user.lastLoginAt,
    };
    usersById.set(user.id, snapshot);
    usersByEmail.set(normalizeEmail(user.email), snapshot);
  }

  return { usersById, usersByEmail };
}

/** Backfills employee.user_id when a matching portal user exists. */
export async function reconcileEmployeePortalLinks(
  employees: EmployeePortalSource[],
  usersById: Map<string, PortalUserSnapshot>,
  usersByEmail: Map<string, PortalUserSnapshot>
): Promise<void> {
  const updates = employees
    .map((employee) => {
      const portalUser = resolvePortalUserFromMaps(
        employee,
        usersById,
        usersByEmail
      );
      if (!portalUser || employee.userId === portalUser.id) {
        return null;
      }
      return prisma.employee.update({
        where: { id: employee.id },
        data: { userId: portalUser.id },
      });
    })
    .filter((promise): promise is ReturnType<typeof prisma.employee.update> =>
      promise !== null
    );

  if (updates.length > 0) {
    await Promise.all(updates);
  }
}

export function resolveEmployeeAccountStatus(
  portalUser: PortalUserSnapshot | null
): AccountStatus {
  if (!portalUser) return "NONE";
  return resolveAccountStatus(portalUser);
}
