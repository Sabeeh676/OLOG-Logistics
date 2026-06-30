import type { SchedulableJobRole } from "@/generated/prisma/client";

export const SCHEDULABLE_JOB_ROLES: SchedulableJobRole[] = [
  "DRIVER",
  "LEAD_DRIVER",
  "DISPATCHER",
];

export const SCHEDULABLE_JOB_ROLE_LABELS: Record<SchedulableJobRole, string> = {
  DRIVER: "Driver",
  LEAD_DRIVER: "Lead Driver",
  DISPATCHER: "Dispatcher",
};

export function isSchedulableJobRole(
  role: SchedulableJobRole | null | undefined
): role is SchedulableJobRole {
  return role != null && SCHEDULABLE_JOB_ROLES.includes(role);
}

export function formatSchedulableJobRoleLabel(
  jobRole: SchedulableJobRole | null | undefined
): string {
  if (!jobRole || !isSchedulableJobRole(jobRole)) {
    return "Not set";
  }
  return SCHEDULABLE_JOB_ROLE_LABELS[jobRole];
}
