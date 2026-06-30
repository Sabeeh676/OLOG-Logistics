import type { TaskPriority, TaskStatus } from "@/generated/prisma/client";
import type { TaskRecord } from "@/lib/tasks/types";

export function serializeTask(task: {
  id: string;
  tenantId: string;
  assigneeId: string;
  assignedByUserId: string | null;
  title: string;
  description: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  dueDate: Date | null;
  shiftId: string | null;
  completionNotes: string | null;
  signatureUrl: string | null;
  completedAt: Date | null;
  isSeriesTemplate: boolean;
  recurrenceType: TaskRecord["recurrenceType"];
  recurrenceEndDate: Date | null;
  seriesId: string | null;
  createdAt: Date;
  updatedAt: Date;
  assignee: TaskRecord["assignee"];
  assignedBy: TaskRecord["assignedBy"];
  photos?: Array<{ id: string; url: string; createdAt: Date }>;
  shift?: {
    id: string;
    startTime: Date;
    endTime: Date;
    locationName: string | null;
  } | null;
}): TaskRecord {
  return {
    id: task.id,
    tenantId: task.tenantId,
    assigneeId: task.assigneeId,
    assignedByUserId: task.assignedByUserId,
    title: task.title,
    description: task.description,
    priority: task.priority,
    status: task.status,
    dueDate: task.dueDate?.toISOString().slice(0, 10) ?? null,
    shiftId: task.shiftId,
    completionNotes: task.completionNotes,
    signatureUrl: task.signatureUrl,
    completedAt: task.completedAt?.toISOString() ?? null,
    isSeriesTemplate: task.isSeriesTemplate,
    recurrenceType: task.recurrenceType,
    recurrenceEndDate:
      task.recurrenceEndDate?.toISOString().slice(0, 10) ?? null,
    seriesId: task.seriesId,
    createdAt: task.createdAt.toISOString(),
    updatedAt: task.updatedAt.toISOString(),
    assignee: task.assignee,
    assignedBy: task.assignedBy,
    photos:
      task.photos?.map((photo) => ({
        id: photo.id,
        url: photo.url,
        createdAt: photo.createdAt.toISOString(),
      })) ?? [],
    shift: task.shift
      ? {
          id: task.shift.id,
          startTime: task.shift.startTime.toISOString(),
          endTime: task.shift.endTime.toISOString(),
          locationName: task.shift.locationName,
        }
      : null,
  };
}
