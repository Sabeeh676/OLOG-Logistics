import type { TaskPriority, TaskStatus } from "@/generated/prisma/client";
import type { RecurrenceType } from "@/generated/prisma/client";

export type TaskRecord = {
  id: string;
  tenantId: string;
  assigneeId: string;
  assignedByUserId: string | null;
  title: string;
  description: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  dueDate: string | null;
  shiftId: string | null;
  completionNotes: string | null;
  signatureUrl: string | null;
  completedAt: string | null;
  isSeriesTemplate: boolean;
  recurrenceType: RecurrenceType;
  recurrenceEndDate: string | null;
  seriesId: string | null;
  createdAt: string;
  updatedAt: string;
  assignee: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    employeeCode: string;
  };
  assignedBy: { id: string; email: string } | null;
  photos: Array<{ id: string; url: string; createdAt: string }>;
  shift: {
    id: string;
    startTime: string;
    endTime: string;
    locationName: string | null;
  } | null;
};

export type ShiftOption = {
  id: string;
  label: string;
  employeeId: string | null;
};

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  PENDING: "Pending",
  IN_PROGRESS: "In Progress",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  LOW: "Low",
  MEDIUM: "Medium",
  HIGH: "High",
  URGENT: "Urgent",
};

export const RECURRENCE_LABELS: Record<RecurrenceType, string> = {
  NONE: "One-time",
  DAILY: "Daily",
  WEEKLY: "Weekly",
  MONTHLY: "Monthly",
};

export const TASK_STATUS_STYLES: Record<TaskStatus, string> = {
  PENDING: "bg-amber-50 text-amber-800 border-amber-200",
  IN_PROGRESS: "bg-blue-50 text-blue-800 border-blue-200",
  COMPLETED: "bg-emerald-50 text-emerald-800 border-emerald-200",
  CANCELLED: "bg-slate-100 text-slate-600 border-slate-200",
};

export const TASK_PRIORITY_STYLES: Record<TaskPriority, string> = {
  LOW: "bg-slate-50 text-slate-600 border-slate-200",
  MEDIUM: "bg-sky-50 text-sky-700 border-sky-200",
  HIGH: "bg-orange-50 text-orange-800 border-orange-200",
  URGENT: "bg-red-50 text-red-800 border-red-200",
};
