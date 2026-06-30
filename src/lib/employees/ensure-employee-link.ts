import type { SessionUser } from "@/lib/auth/types";
import { provisionUserForEmployee } from "@/lib/users/provision-user";
import { prisma } from "@/lib/prisma";

/** Resolves employee profile for session; links by userId or email when needed. */
export async function ensureEmployeeLinkForSession(
  tenantId: string,
  session: SessionUser
) {
  const byUserId = await prisma.employee.findFirst({
    where: { tenantId, userId: session.id, isActive: true },
  });
  if (byUserId) return byUserId;

  const byEmail = await prisma.employee.findFirst({
    where: {
      tenantId,
      email: { equals: session.email, mode: "insensitive" },
      isActive: true,
    },
  });

  if (!byEmail) return null;

  if (!byEmail.userId) {
    await provisionUserForEmployee(tenantId, {
      id: byEmail.id,
      email: byEmail.email,
      role: byEmail.role,
      firstName: byEmail.firstName,
      lastName: byEmail.lastName,
    });
  } else if (byEmail.userId !== session.id) {
    await prisma.employee.update({
      where: { id: byEmail.id },
      data: { userId: session.id },
    });
  }

  return prisma.employee.findFirst({
    where: { id: byEmail.id },
  });
}
