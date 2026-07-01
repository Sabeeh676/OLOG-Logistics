import type { EmployeeWorkStatus } from "@/generated/prisma/client";
import { queueNotification } from "@/lib/notifications/inapp";
import { prisma } from "@/lib/prisma";
import {
  EMPLOYEE_WORK_STATUS_LABELS,
  WORK_ITEM_KIND_LABELS,
  type WorkItemKind,
} from "@/lib/work-items/types";

export async function notifyEmployeeWorkStatusUpdated(input: {
  tenantId: string;
  employeeName: string;
  employeeCode: string;
  kind: WorkItemKind;
  title: string;
  description: string | null;
  status: EmployeeWorkStatus;
}): Promise<void> {
  const statusLabel = EMPLOYEE_WORK_STATUS_LABELS[input.status];
  const kindLabel = WORK_ITEM_KIND_LABELS[input.kind];
  const message = `${input.employeeName} (${input.employeeCode}) updated ${kindLabel.toLowerCase()} "${input.title}" to ${statusLabel}.${input.description ? ` ${input.description}` : ""}`;

  const managers = await prisma.user.findMany({
    where: {
      tenantId: input.tenantId,
      isActive: true,
      role: { in: ["COMPANY_ADMIN", "SUPERVISOR"] },
    },
    select: { id: true },
  });

  for (const manager of managers) {
    queueNotification({
      tenantId: input.tenantId,
      audience: "USER",
      userId: manager.id,
      title: `${kindLabel} status updated`,
      message,
      href: "/dashboard/tasks",
    });
  }
}
