import { employeeListInclude } from "@/lib/employees/queries";
import {
  loadTenantPortalUserMaps,
  reconcileEmployeePortalLinks,
  resolveEmployeeAccountStatus,
  resolvePortalUserFromMaps,
} from "@/lib/employees/portal-account";
import { serializeEmployee } from "@/lib/employees/types";
import { prisma } from "@/lib/prisma";

/** Loads tenant employees with accurate portal account status. */
export async function listTenantEmployeesForDisplay(tenantId: string) {
  const employees = await prisma.employee.findMany({
    where: { tenantId },
    include: employeeListInclude,
    orderBy: [{ isActive: "desc" }, { lastName: "asc" }],
  });

  const { usersById, usersByEmail } = await loadTenantPortalUserMaps(tenantId);
  await reconcileEmployeePortalLinks(employees, usersById, usersByEmail);

  return employees.map((employee) => {
    const portalUser = resolvePortalUserFromMaps(
      employee,
      usersById,
      usersByEmail
    );

    const serialized = serializeEmployee({
      ...employee,
      user: portalUser
        ? {
            id: portalUser.id,
            passwordHash: portalUser.passwordHash,
            mustChangePassword: portalUser.mustChangePassword,
            isActive: true,
          }
        : null,
    });

    return {
      ...serialized,
      userId: portalUser?.id ?? serialized.userId,
      accountStatus: resolveEmployeeAccountStatus(portalUser),
    };
  });
}
