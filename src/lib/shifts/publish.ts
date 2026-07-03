import { ApiError } from "@/lib/api/errors";
import { notifyScheduleWeekPublished } from "@/lib/notifications/workforce";
import { prisma } from "@/lib/prisma";
import { getTenantSettings } from "@/lib/tenant-settings/service";

export type ShiftPublishFields = {
  publishedAt: Date | null;
  publishedByUserId: string | null;
};

/** One-time migration: existing shifts are treated as already published. */
export async function ensureShiftPublishBackfill(tenantId: string): Promise<void> {
  const settings = await prisma.tenantSetting.findUnique({
    where: { tenantId },
    select: { schedulePublishMigrated: true },
  });

  if (settings?.schedulePublishMigrated) {
    return;
  }

  await prisma.$executeRaw`
    UPDATE shifts
    SET published_at = created_at
    WHERE tenant_id = ${tenantId}::uuid
      AND published_at IS NULL
  `;

  await prisma.tenantSetting.update({
    where: { tenantId },
    data: { schedulePublishMigrated: true },
  });
}

export async function isSchedulePublishRequired(tenantId: string): Promise<boolean> {
  const settings = await getTenantSettings(tenantId);
  return settings.requireSchedulePublish ?? true;
}

export function isShiftPublished(shift: { publishedAt: Date | null }): boolean {
  return shift.publishedAt !== null;
}

export const employeeVisibleShiftFilter = {
  publishedAt: { not: null },
} as const;

export async function initialShiftPublishFields(
  tenantId: string
): Promise<ShiftPublishFields> {
  return resolveShiftPublishFields(tenantId, { hasAssignee: false });
}

/** Assigned shifts are visible to employees immediately; only unassigned planning rows stay draft. */
export async function resolveShiftPublishFields(
  tenantId: string,
  options: { hasAssignee: boolean; publishedByUserId?: string | null }
): Promise<ShiftPublishFields> {
  const required = await isSchedulePublishRequired(tenantId);

  if (!required || options.hasAssignee) {
    return {
      publishedAt: new Date(),
      publishedByUserId: options.publishedByUserId ?? null,
    };
  }

  return { publishedAt: null, publishedByUserId: null };
}

/** Repairs assigned shifts that were saved as drafts before auto-publish on assignment. */
export async function publishAssignedDraftShiftsForEmployee(
  tenantId: string,
  employeeId: string
): Promise<number> {
  const result = await prisma.shift.updateMany({
    where: {
      tenantId,
      employeeId,
      status: "ASSIGNED",
      publishedAt: null,
    },
    data: { publishedAt: new Date() },
  });

  return result.count;
}

/** When publish workflow is on, edits to a published shift revert it to draft. */
export async function unpublishFieldsOnEdit(
  tenantId: string,
  existing: { publishedAt: Date | null; employeeId: string | null },
  options?: { assignedEmployeeId?: string | null }
): Promise<Partial<ShiftPublishFields> | undefined> {
  const required = await isSchedulePublishRequired(tenantId);
  if (!required || existing.publishedAt === null) {
    return undefined;
  }

  const nextAssignee =
    options?.assignedEmployeeId !== undefined
      ? options.assignedEmployeeId
      : existing.employeeId;

  // Same assignee: keep the shift published and notify via shift-updated instead.
  if (existing.employeeId && nextAssignee === existing.employeeId) {
    return undefined;
  }

  return { publishedAt: null, publishedByUserId: null };
}

export type WeekPublishSummary = {
  published: number;
  employeeCount: number;
  weekStart: string;
  weekEnd: string;
  targetedEmployeeIds: string[];
};

function parseWeekStart(value: string): Date {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new ApiError(400, "Invalid week start date.");
  }
  date.setHours(0, 0, 0, 0);
  return date;
}

export async function countDraftShiftsInWeek(
  tenantId: string,
  weekStartInput: string
): Promise<number> {
  const weekStart = parseWeekStart(weekStartInput);
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 7);

  return prisma.shift.count({
    where: {
      tenantId,
      publishedAt: null,
      status: { not: "CANCELLED" },
      startTime: { gte: weekStart, lt: weekEnd },
    },
  });
}

export async function publishWeekShifts(
  tenantId: string,
  weekStartInput: string,
  publishedByUserId: string,
  options?: { employeeIds?: string[] }
): Promise<WeekPublishSummary> {
  const required = await isSchedulePublishRequired(tenantId);
  if (!required) {
    throw new ApiError(400, "Schedule publish workflow is disabled for this company.");
  }

  const weekStart = parseWeekStart(weekStartInput);
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 7);
  const now = new Date();
  const targetedEmployeeIds = options?.employeeIds?.filter(Boolean) ?? [];

  if (options?.employeeIds && targetedEmployeeIds.length === 0) {
    throw new ApiError(400, "Select at least one employee to notify.");
  }

  const drafts = await prisma.shift.findMany({
    where: {
      tenantId,
      publishedAt: null,
      status: { not: "CANCELLED" },
      startTime: { gte: weekStart, lt: weekEnd },
      ...(targetedEmployeeIds.length > 0
        ? { employeeId: { in: targetedEmployeeIds } }
        : {}),
    },
    select: {
      id: true,
      employeeId: true,
      startTime: true,
      endTime: true,
      locationName: true,
      status: true,
    },
    orderBy: { startTime: "asc" },
  });

  if (drafts.length === 0) {
    throw new ApiError(
      400,
      targetedEmployeeIds.length > 0
        ? "No draft shifts for the selected employees in this week."
        : "No draft shifts in this week to publish."
    );
  }

  await prisma.shift.updateMany({
    where: {
      id: { in: drafts.map((shift) => shift.id) },
      tenantId,
    },
    data: {
      publishedAt: now,
      publishedByUserId,
    },
  });

  const byEmployee = new Map<string, string[]>();
  for (const shift of drafts) {
    if (!shift.employeeId || shift.status !== "ASSIGNED") continue;
    const existing = byEmployee.get(shift.employeeId) ?? [];
    existing.push(shift.id);
    byEmployee.set(shift.employeeId, existing);
  }

  for (const [employeeId, shiftIds] of byEmployee) {
    void notifyScheduleWeekPublished({
      tenantId,
      employeeId,
      shiftIds,
      weekStart,
    }).catch((error) => {
      console.error("[notify:schedule-published]", error);
    });
  }

  return {
    published: drafts.length,
    employeeCount: byEmployee.size,
    weekStart: weekStart.toISOString(),
    weekEnd: weekEnd.toISOString(),
    targetedEmployeeIds,
  };
}
