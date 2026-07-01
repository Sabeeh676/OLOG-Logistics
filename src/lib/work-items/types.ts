import type { EmployeeWorkStatus, TaskPriority } from "@/generated/prisma/client";
import type { TaskRecord } from "@/lib/tasks/types";

export type WorkItemKind = "TASK" | "SHIFT" | "DISPATCH";

export type WorkItemFilterStatus = "PENDING" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";

export type WorkItemRecord = {
  kind: WorkItemKind;
  id: string;
  focusKey: string;
  title: string;
  description: string | null;
  status: WorkItemFilterStatus;
  employeeStatus: EmployeeWorkStatus | null;
  priority: TaskPriority;
  dueDate: string | null;
  updatedAt: string;
  meta: {
    routeNumber?: string;
    origin?: string;
    destination?: string;
    vehicleLabel?: string;
    startTime?: string;
    endTime?: string;
    location?: string | null;
    operationalStatus?: string;
  };
  task?: TaskRecord;
  assignee?: {
    id: string;
    firstName: string;
    lastName: string;
    employeeCode: string;
  };
};

export const EMPLOYEE_WORK_STATUS_LABELS: Record<EmployeeWorkStatus, string> = {
  PENDING: "Pending",
  ACKNOWLEDGED: "Acknowledged",
  IN_PROGRESS: "In progress",
  COMPLETED: "Completed",
  UNABLE: "Unable to complete",
};

export const WORK_ITEM_KIND_LABELS: Record<WorkItemKind, string> = {
  TASK: "Task",
  SHIFT: "Shift",
  DISPATCH: "Dispatch",
};

export const WORK_ITEM_STATUS_STYLES: Record<WorkItemFilterStatus, string> = {
  PENDING: "bg-amber-50 text-amber-800 border-amber-200",
  IN_PROGRESS: "bg-blue-50 text-blue-800 border-blue-200",
  COMPLETED: "bg-emerald-50 text-emerald-800 border-emerald-200",
  CANCELLED: "bg-slate-100 text-slate-600 border-slate-200",
};

export function isWorkItemOpen(item: WorkItemRecord): boolean {
  return item.status === "PENDING" || item.status === "IN_PROGRESS";
}

export function normalizeEmployeeWorkStatus(
  status: EmployeeWorkStatus
): WorkItemFilterStatus {
  switch (status) {
    case "PENDING":
    case "ACKNOWLEDGED":
      return "PENDING";
    case "IN_PROGRESS":
      return "IN_PROGRESS";
    case "COMPLETED":
    case "UNABLE":
      return "COMPLETED";
    default:
      return "PENDING";
  }
}
