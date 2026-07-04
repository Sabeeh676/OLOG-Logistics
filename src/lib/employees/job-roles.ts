import type { SchedulableJobRole } from "@/generated/prisma/client";

/** Active schedulable roles shown in UI (Lead Driver deprecated — maps to Driver). */
export const SCHEDULABLE_JOB_ROLES: SchedulableJobRole[] = [
  "DRIVER",
  "DISPATCHER",
];

export const SCHEDULABLE_JOB_ROLE_LABELS: Record<
  "DRIVER" | "DISPATCHER" | "LEAD_DRIVER",
  string
> = {
  DRIVER: "Driver",
  DISPATCHER: "Dispatcher",
  LEAD_DRIVER: "Driver",
};

export function isSchedulableJobRole(
  role: SchedulableJobRole | null | undefined
): role is SchedulableJobRole {
  return role != null && (SCHEDULABLE_JOB_ROLES.includes(role) || role === "LEAD_DRIVER");
}

export function normalizeSchedulableJobRole(
  jobRole: SchedulableJobRole | null | undefined
): SchedulableJobRole | null {
  if (!jobRole) return null;
  if (jobRole === "LEAD_DRIVER") return "DRIVER";
  return jobRole;
}

export function formatSchedulableJobRoleLabel(
  jobRole: SchedulableJobRole | null | undefined
): string {
  if (!jobRole || !isSchedulableJobRole(jobRole)) {
    return "Not set";
  }
  return SCHEDULABLE_JOB_ROLE_LABELS[jobRole];
}
