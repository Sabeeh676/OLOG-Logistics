import { isValidTenantId } from "@/lib/audit/request-meta";
import type { AuditAction, AuditLogListResult, AuditLogRecord } from "@/lib/audit/types";
import { prisma } from "@/lib/prisma";

export type { AuditLogListResult, AuditLogRecord } from "@/lib/audit/types";

function startOfDay(dateKey: string): Date {
  const date = new Date(`${dateKey}T00:00:00`);
  date.setHours(0, 0, 0, 0);
  return date;
}

function endOfDay(dateKey: string): Date {
  const date = new Date(`${dateKey}T23:59:59.999`);
  return date;
}

export async function listAuditLogs(
  tenantId: string,
  filters: {
    userId?: string;
    action?: AuditAction;
    startDate?: string;
    endDate?: string;
    page?: number;
    pageSize?: number;
  }
): Promise<AuditLogListResult> {
  const page = filters.page ?? 1;
  const pageSize = filters.pageSize ?? 50;

  if (!isValidTenantId(tenantId)) {
    return { logs: [], total: 0, page, pageSize };
  }

  const createdAt: { gte?: Date; lte?: Date } = {};
  if (filters.startDate) {
    createdAt.gte = startOfDay(filters.startDate);
  }
  if (filters.endDate) {
    createdAt.lte = endOfDay(filters.endDate);
  }

  const where = {
    tenantId,
    ...(filters.userId ? { userId: filters.userId } : {}),
    ...(filters.action ? { action: filters.action } : {}),
    ...(Object.keys(createdAt).length > 0 ? { createdAt } : {}),
  };

  const rows = await prisma.auditLog.findMany({
    where,
    orderBy: { createdAt: "desc" },
    skip: (page - 1) * pageSize,
    take: pageSize,
    include: {
      user: {
        select: {
          email: true,
          employee: {
            select: { firstName: true, lastName: true },
          },
        },
      },
    },
  });

  const total = await prisma.auditLog.count({ where });

  const logs: AuditLogRecord[] = rows.map((row) => {
    const employee = row.user?.employee;
    const userName = employee
      ? `${employee.firstName} ${employee.lastName}`.trim()
      : null;

    return {
      id: row.id,
      tenantId: row.tenantId,
      tenantName: null,
      userId: row.userId,
      userEmail: row.user?.email ?? null,
      userName,
      action: row.action,
      entityType: row.entityType,
      entityId: row.entityId,
      ipAddress: row.ipAddress,
      createdAt: row.createdAt.toISOString(),
    };
  });

  return { logs, total, page, pageSize };
}

export async function listGlobalAuditLogs(filters: {
  tenantId?: string;
  userId?: string;
  action?: AuditAction;
  startDate?: string;
  endDate?: string;
  page?: number;
  pageSize?: number;
}): Promise<AuditLogListResult> {
  const page = filters.page ?? 1;
  const pageSize = filters.pageSize ?? 50;

  const createdAt: { gte?: Date; lte?: Date } = {};
  if (filters.startDate) {
    createdAt.gte = startOfDay(filters.startDate);
  }
  if (filters.endDate) {
    createdAt.lte = endOfDay(filters.endDate);
  }

  const where = {
    ...(filters.tenantId ? { tenantId: filters.tenantId } : {}),
    ...(filters.userId ? { userId: filters.userId } : {}),
    ...(filters.action ? { action: filters.action } : {}),
    ...(Object.keys(createdAt).length > 0 ? { createdAt } : {}),
  };

  const rows = await prisma.auditLog.findMany({
    where,
    orderBy: { createdAt: "desc" },
    skip: (page - 1) * pageSize,
    take: pageSize,
    include: {
      tenant: { select: { name: true } },
      user: {
        select: {
          email: true,
          employee: {
            select: { firstName: true, lastName: true },
          },
        },
      },
    },
  });

  const total = await prisma.auditLog.count({ where });

  const logs: AuditLogRecord[] = rows.map((row) => {
    const employee = row.user?.employee;
    const userName = employee
      ? `${employee.firstName} ${employee.lastName}`.trim()
      : null;

    return {
      id: row.id,
      tenantId: row.tenantId,
      tenantName: row.tenant.name,
      userId: row.userId,
      userEmail: row.user?.email ?? null,
      userName,
      action: row.action,
      entityType: row.entityType,
      entityId: row.entityId,
      ipAddress: row.ipAddress,
      createdAt: row.createdAt.toISOString(),
    };
  });

  return { logs, total, page, pageSize };
}
