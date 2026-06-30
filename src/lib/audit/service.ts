import type { Prisma } from "@/generated/prisma/client";
import type { AuditAction, AuditEntityType } from "@/lib/audit/types";
import { isValidTenantId } from "@/lib/audit/request-meta";
import { prisma } from "@/lib/prisma";

export type WriteAuditLogInput = {
  tenantId: string;
  userId?: string | null;
  action: AuditAction;
  entityType: AuditEntityType;
  entityId?: string | null;
  ipAndDevice?: string | null;
  beforeData?: Prisma.InputJsonValue;
  afterData?: Prisma.InputJsonValue;
};

export async function writeAuditLog(input: WriteAuditLogInput): Promise<void> {
  if (!isValidTenantId(input.tenantId)) {
    console.warn("[audit] skipped — invalid tenant id");
    return;
  }

  await prisma.auditLog.create({
    data: {
      tenantId: input.tenantId,
      userId: input.userId ?? null,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      ipAddress: input.ipAndDevice ?? null,
      beforeData: input.beforeData ?? undefined,
      afterData: input.afterData ?? undefined,
    },
  });
}

/** Non-blocking audit write — never fails the caller's primary operation. */
export function recordAuditLog(input: WriteAuditLogInput): void {
  void writeAuditLog(input).catch((error) => {
    console.error("[audit:error]", error instanceof Error ? error.message : error);
  });
}
