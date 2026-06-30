import type { UserRole } from "@/lib/auth/types";
import type { AccountStatus } from "@/lib/employees/account-status";
import { resolveAccountStatus } from "@/lib/employees/account-status";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";

export type ProvisionEmployeeInput = {
  id: string;
  email: string;
  role: UserRole;
  firstName: string;
  lastName: string;
};

/** Creates or links a User row for an employee within the same tenant. */
export async function provisionUserForEmployee(
  tenantId: string,
  employee: ProvisionEmployeeInput,
  tx?: Prisma.TransactionClient
): Promise<{ userId: string; accountStatus: AccountStatus }> {
  const db = tx ?? prisma;
  const email = employee.email.trim().toLowerCase();
  const role =
    employee.role === "SYSTEM_ADMIN" ? "EMPLOYEE" : employee.role;

  let user = await db.user.findFirst({
    where: { tenantId, email: { equals: email, mode: "insensitive" } },
  });

  if (!user) {
    user = await db.user.create({
      data: {
        tenantId,
        email,
        role,
        passwordHash: null,
        isActive: true,
      },
    });
  } else {
    user = await db.user.update({
      where: { id: user.id },
      data: { role, isActive: true },
    });
  }

  await db.employee.update({
    where: { id: employee.id },
    data: { userId: user.id },
  });

  return {
    userId: user.id,
    accountStatus: resolveAccountStatus(user),
  };
}

/** Syncs user email/role when employee profile is updated. */
export async function syncUserFromEmployee(
  tenantId: string,
  employee: {
    id: string;
    userId: string | null;
    email: string;
    role: UserRole;
    firstName: string;
    lastName: string;
  }
): Promise<void> {
  const email = employee.email.trim().toLowerCase();
  const role =
    employee.role === "SYSTEM_ADMIN" ? "EMPLOYEE" : employee.role;

  if (employee.userId) {
    await prisma.user.update({
      where: { id: employee.userId },
      data: { email, role },
    });
    return;
  }

  await provisionUserForEmployee(tenantId, {
    id: employee.id,
    email,
    role: employee.role,
    firstName: employee.firstName,
    lastName: employee.lastName,
  });
}
