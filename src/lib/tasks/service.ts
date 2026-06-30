import { ApiError } from "@/lib/api/errors";
import type { TaskPriority, TaskStatus } from "@/generated/prisma/client";
import type { RecurrenceType } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import {
  spawnInitialRecurringInstances,
} from "@/lib/tasks/recurrence";
import { serializeTask } from "@/lib/tasks/serialize";
import type { TaskRecord, ShiftOption } from "@/lib/tasks/types";
import { saveTaskImage } from "@/lib/storage/local-files";

const taskInclude = {
  assignee: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      employeeCode: true,
    },
  },
  assignedBy: {
    select: {
      id: true,
      email: true,
    },
  },
  photos: {
    orderBy: { createdAt: "asc" as const },
    select: { id: true, url: true, createdAt: true },
  },
  shift: {
    select: {
      id: true,
      startTime: true,
      endTime: true,
      locationName: true,
    },
  },
} as const;

function parseDueDate(value: string): Date {
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) {
    throw new ApiError(400, "Invalid due date.");
  }
  return date;
}

export { serializeTask };

export async function listTasks(
  tenantId: string,
  options?: { status?: TaskStatus; assigneeId?: string }
): Promise<TaskRecord[]> {
  const tasks = await prisma.task.findMany({
    where: {
      tenantId,
      isSeriesTemplate: false,
      ...(options?.status ? { status: options.status } : {}),
      ...(options?.assigneeId ? { assigneeId: options.assigneeId } : {}),
    },
    include: taskInclude,
    orderBy: [
      { status: "asc" },
      { dueDate: "asc" },
      { createdAt: "desc" },
    ],
  });

  return tasks.map(serializeTask);
}

export async function countOpenTasksForEmployee(
  tenantId: string,
  employeeId: string
): Promise<number> {
  return prisma.task.count({
    where: {
      tenantId,
      assigneeId: employeeId,
      isSeriesTemplate: false,
      status: { in: ["PENDING", "IN_PROGRESS"] },
    },
  });
}

export async function getTask(
  tenantId: string,
  id: string
): Promise<TaskRecord> {
  const task = await prisma.task.findFirst({
    where: { id, tenantId, isSeriesTemplate: false },
    include: taskInclude,
  });

  if (!task) {
    throw new ApiError(404, "Task not found.");
  }

  return serializeTask(task);
}

async function assertAssigneeInTenant(
  tenantId: string,
  assigneeId: string
): Promise<void> {
  const assignee = await prisma.employee.findFirst({
    where: { id: assigneeId, tenantId, isActive: true },
    select: { id: true },
  });

  if (!assignee) {
    throw new ApiError(404, "Assignee employee not found.");
  }
}

async function assertShiftInTenant(
  tenantId: string,
  shiftId: string
): Promise<void> {
  const shift = await prisma.shift.findFirst({
    where: { id: shiftId, tenantId },
    select: { id: true },
  });

  if (!shift) {
    throw new ApiError(404, "Linked shift not found.");
  }
}

export async function createTask(
  tenantId: string,
  assignedByUserId: string,
  input: {
    assigneeId: string;
    title: string;
    description?: string;
    priority?: TaskPriority;
    dueDate?: string;
    shiftId?: string;
    recurrenceType?: RecurrenceType;
    recurrenceEndDate?: string;
  }
): Promise<TaskRecord> {
  await assertAssigneeInTenant(tenantId, input.assigneeId);

  if (input.shiftId) {
    await assertShiftInTenant(tenantId, input.shiftId);
  }

  const recurrenceType = input.recurrenceType ?? "NONE";
  const dueDate = input.dueDate ? parseDueDate(input.dueDate) : null;
  const recurrenceEndDate = input.recurrenceEndDate
    ? parseDueDate(input.recurrenceEndDate)
    : null;

  if (recurrenceType !== "NONE") {
    if (!dueDate) {
      throw new ApiError(400, "Due date is required for recurring tasks.");
    }

    const template = await prisma.task.create({
      data: {
        tenantId,
        assigneeId: input.assigneeId,
        assignedByUserId,
        title: input.title,
        description: input.description ?? null,
        priority: input.priority ?? "MEDIUM",
        dueDate,
        shiftId: input.shiftId ?? null,
        isSeriesTemplate: true,
        recurrenceType,
        recurrenceEndDate,
        status: "PENDING",
      },
      include: taskInclude,
    });

    await spawnInitialRecurringInstances(
      template.id,
      dueDate,
      recurrenceType,
      recurrenceEndDate
    );

    const firstInstance = await prisma.task.findFirst({
      where: { seriesId: template.id, isSeriesTemplate: false },
      include: taskInclude,
      orderBy: { dueDate: "asc" },
    });

    if (!firstInstance) {
      throw new ApiError(500, "Failed to create recurring task instance.");
    }

    return serializeTask(firstInstance);
  }

  const task = await prisma.task.create({
    data: {
      tenantId,
      assigneeId: input.assigneeId,
      assignedByUserId,
      title: input.title,
      description: input.description ?? null,
      priority: input.priority ?? "MEDIUM",
      dueDate,
      shiftId: input.shiftId ?? null,
    },
    include: taskInclude,
  });

  return serializeTask(task);
}

export async function updateTask(
  tenantId: string,
  id: string,
  input: {
    assigneeId?: string;
    title?: string;
    description?: string | null;
    priority?: TaskPriority;
    dueDate?: string | null;
    shiftId?: string | null;
    status?: TaskStatus;
    completionNotes?: string | null;
  }
): Promise<TaskRecord> {
  const existing = await prisma.task.findFirst({
    where: { id, tenantId, isSeriesTemplate: false },
    select: { id: true, status: true },
  });

  if (!existing) {
    throw new ApiError(404, "Task not found.");
  }

  if (input.assigneeId) {
    await assertAssigneeInTenant(tenantId, input.assigneeId);
  }

  if (input.shiftId) {
    await assertShiftInTenant(tenantId, input.shiftId);
  }

  const nextStatus = input.status;
  if (nextStatus === "COMPLETED" && existing.status === "CANCELLED") {
    throw new ApiError(400, "Cannot complete a cancelled task.");
  }

  const task = await prisma.task.update({
    where: { id },
    data: {
      ...(input.assigneeId !== undefined ? { assigneeId: input.assigneeId } : {}),
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.priority !== undefined ? { priority: input.priority } : {}),
      ...(input.dueDate !== undefined
        ? { dueDate: input.dueDate ? parseDueDate(input.dueDate) : null }
        : {}),
      ...(input.shiftId !== undefined ? { shiftId: input.shiftId } : {}),
      ...(input.completionNotes !== undefined
        ? { completionNotes: input.completionNotes }
        : {}),
      ...(nextStatus !== undefined
        ? {
            status: nextStatus,
            completedAt:
              nextStatus === "COMPLETED"
                ? new Date()
                : nextStatus === "PENDING" || nextStatus === "IN_PROGRESS"
                  ? null
                  : undefined,
          }
        : {}),
    },
    include: taskInclude,
  });

  return serializeTask(task);
}

export async function updateOwnTaskStatus(
  tenantId: string,
  taskId: string,
  employeeId: string,
  input: {
    status: "IN_PROGRESS" | "COMPLETED";
    completionNotes?: string;
  }
): Promise<TaskRecord> {
  const existing = await prisma.task.findFirst({
    where: { id: taskId, tenantId, assigneeId: employeeId, isSeriesTemplate: false },
    select: { id: true, status: true },
  });

  if (!existing) {
    throw new ApiError(404, "Task not found.");
  }

  if (existing.status === "CANCELLED" || existing.status === "COMPLETED") {
    throw new ApiError(400, "This task can no longer be updated.");
  }

  if (input.status === "COMPLETED") {
    throw new ApiError(
      400,
      "Use the task completion endpoint to submit notes, photos, and signature."
    );
  }

  const task = await prisma.task.update({
    where: { id: taskId },
    data: { status: input.status },
    include: taskInclude,
  });

  return serializeTask(task);
}

export async function completeTask(
  tenantId: string,
  taskId: string,
  employeeId: string,
  input: {
    completionNotes?: string;
    signatureDataUrl?: string;
    photos?: string[];
  }
): Promise<TaskRecord> {
  const existing = await prisma.task.findFirst({
    where: { id: taskId, tenantId, assigneeId: employeeId, isSeriesTemplate: false },
    select: { id: true, status: true },
  });

  if (!existing) {
    throw new ApiError(404, "Task not found.");
  }

  if (existing.status === "CANCELLED" || existing.status === "COMPLETED") {
    throw new ApiError(400, "This task can no longer be completed.");
  }

  let signatureUrl: string | null = null;
  const photoUrls: string[] = [];

  if (input.signatureDataUrl) {
    signatureUrl = await saveTaskImage(
      tenantId,
      taskId,
      input.signatureDataUrl,
      "signature"
    );
  }

  for (const photo of input.photos ?? []) {
    photoUrls.push(await saveTaskImage(tenantId, taskId, photo, "photo"));
  }

  const task = await prisma.$transaction(async (tx) => {
    if (photoUrls.length > 0) {
      await tx.taskPhoto.createMany({
        data: photoUrls.map((url) => ({
          tenantId,
          taskId,
          url,
        })),
      });
    }

    return tx.task.update({
      where: { id: taskId },
      data: {
        status: "COMPLETED",
        completedAt: new Date(),
        completionNotes: input.completionNotes?.trim() || null,
        signatureUrl,
      },
      include: taskInclude,
    });
  });

  return serializeTask(task);
}

export async function listShiftOptionsForTasks(
  tenantId: string
): Promise<ShiftOption[]> {
  const now = new Date();
  now.setDate(now.getDate() - 1);

  const shifts = await prisma.shift.findMany({
    where: {
      tenantId,
      startTime: { gte: now },
      status: { in: ["ASSIGNED", "UNASSIGNED"] },
    },
    orderBy: { startTime: "asc" },
    take: 100,
    select: {
      id: true,
      employeeId: true,
      startTime: true,
      endTime: true,
      locationName: true,
    },
  });

  return shifts.map((shift) => ({
    id: shift.id,
    employeeId: shift.employeeId,
    label: `${shift.startTime.toISOString().slice(0, 16).replace("T", " ")} – ${shift.endTime.toISOString().slice(11, 16)}${shift.locationName ? ` · ${shift.locationName}` : ""}`,
  }));
}
