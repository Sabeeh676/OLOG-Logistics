import type { RecurrenceType } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { notifyTaskAssigned } from "@/lib/tasks/notify";
import { serializeTask } from "@/lib/tasks/serialize";

function parseDateKey(value: string | Date): Date {
  if (value instanceof Date) {
    const copy = new Date(value);
    copy.setHours(12, 0, 0, 0);
    return copy;
  }
  return new Date(`${value}T12:00:00`);
}

export function advanceDueDate(date: Date, recurrenceType: RecurrenceType): Date {
  const next = new Date(date);
  next.setHours(12, 0, 0, 0);

  if (recurrenceType === "DAILY") {
    next.setDate(next.getDate() + 1);
    return next;
  }

  if (recurrenceType === "WEEKLY") {
    next.setDate(next.getDate() + 7);
    return next;
  }

  if (recurrenceType === "MONTHLY") {
    next.setMonth(next.getMonth() + 1);
    return next;
  }

  return next;
}

function isPastRecurrenceEnd(
  dueDate: Date,
  recurrenceEndDate: Date | null
): boolean {
  if (!recurrenceEndDate) return false;
  const end = parseDateKey(recurrenceEndDate);
  return dueDate.getTime() > end.getTime();
}

export async function createTaskInstanceFromTemplate(
  templateId: string,
  dueDate: Date
) {
  const template = await prisma.task.findFirst({
    where: { id: templateId, isSeriesTemplate: true },
  });

  if (!template) return null;

  const instance = await prisma.task.create({
    data: {
      tenantId: template.tenantId,
      assigneeId: template.assigneeId,
      assignedByUserId: template.assignedByUserId,
      title: template.title,
      description: template.description,
      priority: template.priority,
      shiftId: template.shiftId,
      dueDate: parseDateKey(dueDate),
      seriesId: template.id,
      status: "PENDING",
    },
    include: {
      assignee: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          employeeCode: true,
        },
      },
      assignedBy: { select: { id: true, email: true } },
      photos: true,
    },
  });

  return instance;
}

export async function spawnInitialRecurringInstances(
  templateId: string,
  firstDueDate: Date,
  recurrenceType: RecurrenceType,
  recurrenceEndDate: Date | null
): Promise<void> {
  let due = parseDateKey(firstDueDate);

  for (let i = 0; i < 8; i += 1) {
    if (isPastRecurrenceEnd(due, recurrenceEndDate)) break;

    const existing = await prisma.task.findFirst({
      where: {
        seriesId: templateId,
        dueDate: due,
        isSeriesTemplate: false,
      },
      select: { id: true },
    });

    if (!existing) {
      await createTaskInstanceFromTemplate(templateId, due);
    }

    if (recurrenceType === "NONE") break;
    due = advanceDueDate(due, recurrenceType);
  }
}

export async function spawnDueRecurringTaskInstances(): Promise<{
  templatesScanned: number;
  instancesCreated: number;
}> {
  const today = new Date();
  today.setHours(23, 59, 59, 999);

  const templates = await prisma.task.findMany({
    where: {
      isSeriesTemplate: true,
      recurrenceType: { not: "NONE" },
      OR: [{ recurrenceEndDate: null }, { recurrenceEndDate: { gte: today } }],
    },
  });

  let instancesCreated = 0;

  for (const template of templates) {
    const latestInstance = await prisma.task.findFirst({
      where: { seriesId: template.id, isSeriesTemplate: false },
      orderBy: { dueDate: "desc" },
      select: { dueDate: true },
    });

    const seedDue =
      latestInstance?.dueDate ??
      template.dueDate ??
      parseDateKey(new Date());

    const nextDue = latestInstance
      ? advanceDueDate(parseDateKey(latestInstance.dueDate!), template.recurrenceType)
      : parseDateKey(seedDue);

    if (nextDue.getTime() > today.getTime()) continue;
    if (isPastRecurrenceEnd(nextDue, template.recurrenceEndDate)) continue;

    const openExists = await prisma.task.findFirst({
      where: {
        seriesId: template.id,
        isSeriesTemplate: false,
        status: { in: ["PENDING", "IN_PROGRESS"] },
      },
      select: { id: true },
    });

    if (openExists) continue;

    const duplicate = await prisma.task.findFirst({
      where: {
        seriesId: template.id,
        dueDate: nextDue,
        isSeriesTemplate: false,
      },
      select: { id: true },
    });

    if (duplicate) continue;

    const instance = await createTaskInstanceFromTemplate(template.id, nextDue);
    if (instance) {
      instancesCreated += 1;
      void notifyTaskAssigned(
        instance.tenantId,
        serializeTask({ ...instance, photos: [], shift: null })
      ).catch((error) => {
        console.error("[notify:recurring-task-cron]", error);
      });
    }
  }

  return { templatesScanned: templates.length, instancesCreated };
}
