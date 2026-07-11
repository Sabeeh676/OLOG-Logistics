import { ApiError } from "@/lib/api/errors";
import { prisma } from "@/lib/prisma";
import { serializeTimesheet } from "@/lib/timesheets/service";
import type { TimesheetRecord } from "@/lib/timesheets/types";

const timesheetInclude = {
  employee: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      employeeCode: true,
    },
  },
  approvedBy: {
    select: {
      id: true,
      email: true,
    },
  },
  entries: {
    include: {
      shift: {
        select: {
          id: true,
          startTime: true,
          endTime: true,
          locationName: true,
        },
      },
    },
    orderBy: { date: "asc" as const },
  },
} as const;

export type BulkApproveResult = {
  approved: number;
  timesheets: TimesheetRecord[];
};

export async function bulkApproveTimesheets(
  tenantId: string,
  reviewerUserId: string,
  timesheetIds?: string[]
): Promise<BulkApproveResult> {
  const where = {
    tenantId,
    status: "SUBMITTED" as const,
    ...(timesheetIds?.length ? { id: { in: timesheetIds } } : {}),
  };

  const pending = await prisma.timesheet.findMany({
    where,
    include: timesheetInclude,
  });

  if (pending.length === 0) {
    throw new ApiError(400, "No submitted timesheets are available to approve.");
  }

  const now = new Date();
  const approvedIds = pending.map((sheet) => sheet.id);

  await prisma.timesheet.updateMany({
    where: { tenantId, id: { in: approvedIds } },
    data: {
      status: "APPROVED",
      approvedById: reviewerUserId,
      approvedAt: now,
      rejectionNote: null,
    },
  });

  const updated = await prisma.timesheet.findMany({
    where: { tenantId, id: { in: approvedIds } },
    include: timesheetInclude,
  });

  const serialized = updated.map(serializeTimesheet);

  const { queueWebhookEvent } = await import("@/lib/webhooks/dispatch");
  const { notifyTimesheetReviewed } = await import("@/lib/notifications/workforce");
  for (const sheet of serialized) {
    queueWebhookEvent(tenantId, "timesheet.approved", {
      timesheetId: sheet.id,
      employeeId: sheet.employeeId,
      periodStart: sheet.periodStart,
      periodEnd: sheet.periodEnd,
      totalHours: sheet.totalHours,
      status: sheet.status,
      bulkApproved: true,
    });
    void notifyTimesheetReviewed(tenantId, sheet).catch((error) => {
      console.error("[notify:timesheet-reviewed]", error);
    });
  }

  return {
    approved: serialized.length,
    timesheets: serialized,
  };
}
