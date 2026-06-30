import type { OnboardingStatus } from "@/generated/prisma/client";

export type OnboardingStatusBadge = {
  label: string;
  className: string;
};

const STATUS_LABELS: Record<OnboardingStatus, string> = {
  NOT_STARTED: "Not started",
  IN_PROGRESS: "In progress",
  COMPLETE: "Complete",
  WAIVED: "Waived",
};

const STATUS_STYLES: Record<OnboardingStatus, string> = {
  NOT_STARTED: "bg-slate-100 text-slate-700",
  IN_PROGRESS: "bg-amber-100 text-amber-800",
  COMPLETE: "bg-emerald-100 text-emerald-800",
  WAIVED: "bg-blue-100 text-blue-800",
};

export function formatOnboardingStatus(status: OnboardingStatus | string): string {
  if (status in STATUS_LABELS) {
    return STATUS_LABELS[status as OnboardingStatus];
  }
  return String(status).replace(/_/g, " ");
}

export function getOnboardingStatusBadge(
  status: OnboardingStatus | string
): OnboardingStatusBadge {
  const key = status as OnboardingStatus;
  return {
    label: formatOnboardingStatus(status),
    className: STATUS_STYLES[key] ?? STATUS_STYLES.NOT_STARTED,
  };
}

export function isOnboardingIncomplete(
  status: OnboardingStatus | string | null | undefined
): boolean {
  return status !== "COMPLETE" && status !== "WAIVED";
}
