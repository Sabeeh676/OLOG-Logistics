import { ApiError } from "@/lib/api/errors";
import { ensureAccountDeletionSchema } from "@/lib/db/ensure-account-deletion-schema";
import type { AccountDeletionRequestView } from "@/lib/account-deletion/types";
import { formatFullName } from "@/lib/employees/types";
import { prisma } from "@/lib/prisma";

function serializeRequest(row: {
  id: string;
  userId: string;
  employeeId: string | null;
  requestedAt: Date;
  user: { email: string; employee: { firstName: string; lastName: string } | null };
  employee: { firstName: string; lastName: string; email: string } | null;
}): AccountDeletionRequestView {
  const employee = row.employee ?? row.user.employee;
  const displayName = employee
    ? formatFullName(employee.firstName, employee.lastName)
    : row.user.email;

  return {
    id: row.id,
    userId: row.userId,
    employeeId: row.employeeId,
    displayName,
    email: row.employee?.email ?? row.user.email,
    requestedAt: row.requestedAt.toISOString(),
  };
}

const requestInclude = {
  user: {
    select: {
      email: true,
      employee: { select: { firstName: true, lastName: true } },
    },
  },
  employee: { select: { firstName: true, lastName: true, email: true } },
} as const;

export async function listPendingAccountDeletionRequests(
  tenantId: string
): Promise<AccountDeletionRequestView[]> {
  await ensureAccountDeletionSchema();

  const rows = await prisma.accountDeletionRequest.findMany({
    where: { tenantId, status: "PENDING" },
    orderBy: { requestedAt: "asc" },
    include: requestInclude,
  });

  return rows.map(serializeRequest);
}

export async function requestMobileAccountDeletion(
  tenantId: string,
  userId: string
): Promise<AccountDeletionRequestView> {
  await ensureAccountDeletionSchema();

  const existing = await prisma.accountDeletionRequest.findFirst({
    where: { tenantId, userId, status: "PENDING" },
    include: requestInclude,
  });
  if (existing) {
    return serializeRequest(existing);
  }

  const employee = await prisma.employee.findFirst({
    where: { tenantId, userId, isActive: true },
    select: { id: true },
  });

  const created = await prisma.accountDeletionRequest.create({
    data: {
      tenantId,
      userId,
      employeeId: employee?.id ?? null,
    },
    include: requestInclude,
  });

  return serializeRequest(created);
}

export async function completeAccountDeletionRequest(
  tenantId: string,
  requestId: string,
  completedByUserId: string
): Promise<AccountDeletionRequestView> {
  await ensureAccountDeletionSchema();

  const request = await prisma.accountDeletionRequest.findFirst({
    where: { id: requestId, tenantId, status: "PENDING" },
    include: requestInclude,
  });

  if (!request) {
    throw new ApiError(404, "Account deletion request not found");
  }

  const now = new Date();

  await prisma.$transaction(async (tx) => {
    await tx.accountDeletionRequest.update({
      where: { id: request.id },
      data: {
        status: "COMPLETED",
        completedAt: now,
        completedByUserId,
      },
    });

    await tx.user.update({
      where: { id: request.userId },
      data: { isActive: false },
    });

    if (request.employeeId) {
      await tx.employee.update({
        where: { id: request.employeeId },
        data: { isActive: false },
      });
    } else {
      const linked = await tx.employee.findFirst({
        where: { tenantId, userId: request.userId },
        select: { id: true },
      });
      if (linked) {
        await tx.employee.update({
          where: { id: linked.id },
          data: { isActive: false },
        });
      }
    }

    await tx.mobilePushToken.deleteMany({
      where: { tenantId, userId: request.userId },
    });
  });

  const updated = await prisma.accountDeletionRequest.findUniqueOrThrow({
    where: { id: request.id },
    include: requestInclude,
  });

  return serializeRequest(updated);
}