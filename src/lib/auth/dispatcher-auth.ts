import { ApiError } from "@/lib/api/errors";
import { requireApiSession } from "@/lib/auth/api-auth";
import {
  isCoordinatorUser,
  type SchedulableJobRoleSlug,
} from "@/lib/auth/dispatcher-utils";
import type { AuthSession } from "@/lib/auth/types";
import type { SessionUser } from "@/lib/auth/types";
import { prisma } from "@/lib/prisma";

export {
  isCoordinatorPortalRole,
  isCoordinatorUser,
  isDispatcherJobRole,
  type SchedulableJobRoleSlug,
} from "@/lib/auth/dispatcher-utils";

export async function enrichSessionUser(user: SessionUser): Promise<SessionUser> {
  if (user.employeeId && user.jobRole !== undefined) {
    return user;
  }

  if (!user.tenantId) {
    return { ...user, employeeId: user.employeeId ?? null, jobRole: user.jobRole ?? null };
  }

  const employee = await prisma.employee.findFirst({
    where: { userId: user.id, tenantId: user.tenantId },
    select: { id: true, jobRole: true },
  });

  return {
    ...user,
    employeeId: employee?.id ?? user.employeeId ?? null,
    jobRole: (employee?.jobRole as SchedulableJobRoleSlug | null) ?? user.jobRole ?? null,
  };
}

export async function requireCoordinatorSession(): Promise<AuthSession> {
  const session = await requireApiSession();
  const user = await enrichSessionUser(session.user);

  if (!isCoordinatorUser(user)) {
    throw new ApiError(
      403,
      "You do not have permission for coordinator scheduling or dispatch actions."
    );
  }

  return { ...session, user };
}
