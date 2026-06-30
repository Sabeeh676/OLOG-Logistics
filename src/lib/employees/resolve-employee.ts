import { ApiError } from "@/lib/api/errors";
import type { SessionUser } from "@/lib/auth/types";
import { ensureEmployeeLinkForSession } from "@/lib/employees/ensure-employee-link";
import { prisma } from "@/lib/prisma";

/** Resolves the Employee row for the logged-in session user. */
export async function resolveEmployeeForSession(
  tenantId: string,
  session: SessionUser
) {
  return ensureEmployeeLinkForSession(tenantId, session);
}

export async function requireEmployeeForSession(
  tenantId: string,
  session: SessionUser
) {
  const employee = await resolveEmployeeForSession(tenantId, session);
  if (!employee) {
    throw new ApiError(
      404,
      "No employee profile found for your account. Contact your administrator."
    );
  }
  return employee;
}

/** Loads user account fields for employee list/detail views. */
export async function getEmployeeUserAccount(userId: string | null) {
  if (!userId) return null;

  return prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      passwordHash: true,
      isActive: true,
    },
  });
}
