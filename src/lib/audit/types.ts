export const AUDIT_ACTIONS = {
  AUTH_LOGIN: "AUTH_LOGIN",
  SHIFT_CREATED: "SHIFT_CREATED",
  SHIFT_UPDATED: "SHIFT_UPDATED",
  SCHEDULE_PUBLISHED: "SCHEDULE_PUBLISHED",
  TIMESHEET_APPROVED: "TIMESHEET_APPROVED",
  TIMESHEET_REJECTED: "TIMESHEET_REJECTED",
  LEAVE_APPROVED: "LEAVE_APPROVED",
  LEAVE_REJECTED: "LEAVE_REJECTED",
  PAYROLL_EXPORTED: "PAYROLL_EXPORTED",
  TASK_CREATED: "TASK_CREATED",
  TASK_UPDATED: "TASK_UPDATED",
  TASK_COMPLETED: "TASK_COMPLETED",
  TASK_CANCELLED: "TASK_CANCELLED",
  AMAZON_PERFORMANCE_IMPORTED: "AMAZON_PERFORMANCE_IMPORTED",
  AMAZON_PAGE_IMPORTED: "AMAZON_PAGE_IMPORTED",
} as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[keyof typeof AUDIT_ACTIONS];

export const AUDIT_ENTITY_TYPES = {
  USER: "User",
  SHIFT: "Shift",
  TIMESHEET: "Timesheet",
  LEAVE_REQUEST: "LeaveRequest",
  PAYROLL_EXPORT: "PayrollExport",
  TASK: "Task",
  AMAZON_PERFORMANCE: "AmazonPerformanceSnapshot",
  AMAZON_IMPORT: "AmazonImportCapture",
} as const;

export type AuditEntityType =
  (typeof AUDIT_ENTITY_TYPES)[keyof typeof AUDIT_ENTITY_TYPES];

export const AUDIT_ACTION_LABELS: Record<AuditAction, string> = {
  AUTH_LOGIN: "User login",
  SHIFT_CREATED: "Shift created",
  SHIFT_UPDATED: "Shift updated",
  SCHEDULE_PUBLISHED: "Schedule published",
  TIMESHEET_APPROVED: "Timesheet approved",
  TIMESHEET_REJECTED: "Timesheet rejected",
  LEAVE_APPROVED: "Leave approved",
  LEAVE_REJECTED: "Leave rejected",
  PAYROLL_EXPORTED: "Payroll exported",
  TASK_CREATED: "Task created",
  TASK_UPDATED: "Task updated",
  TASK_COMPLETED: "Task completed",
  TASK_CANCELLED: "Task cancelled",
  AMAZON_PERFORMANCE_IMPORTED: "Amazon performance imported",
  AMAZON_PAGE_IMPORTED: "Amazon page imported",
};

export type AuditLogRecord = {
  id: string;
  tenantId: string;
  tenantName: string | null;
  userId: string | null;
  userEmail: string | null;
  userName: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  ipAddress: string | null;
  createdAt: string;
};

export type AuditLogListResult = {
  logs: AuditLogRecord[];
  total: number;
  page: number;
  pageSize: number;
};
