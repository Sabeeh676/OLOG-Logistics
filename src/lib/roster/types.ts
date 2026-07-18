import type { RosterBlockType, RosterWeekStatus } from "@/generated/prisma/client";
import { getWeekStart } from "@/lib/shifts/types";

export type { RosterBlockType, RosterWeekStatus };

export type RosterSummaryRowKey = "rostered" | "backups" | "training";

export type RosterBlockConfig = {
  value: RosterBlockType;
  label: string;
  shortLabel: string;
  bgClass: string;
  textClass: string;
};

export const ROSTER_BLOCK_TYPES: RosterBlockConfig[] = [
  {
    value: "STANDARD_PARCEL",
    label: "Standard Parcel",
    shortLabel: "Parcel",
    // Matches reference "Driver" lavender swatch
    bgClass: "bg-violet-100",
    textClass: "text-violet-900",
  },
  {
    value: "BACKUP",
    label: "Backup",
    shortLabel: "Backup",
    // Matches reference light-blue/cyan swatch
    bgClass: "bg-sky-100",
    textClass: "text-sky-900",
  },
  {
    value: "TRAINING",
    label: "Training",
    shortLabel: "Training",
    // Matches reference yellow swatch
    bgClass: "bg-yellow-200",
    textClass: "text-yellow-950",
  },
  {
    value: "DISPATCH",
    label: "Dispatch",
    shortLabel: "Dispatch",
    // Matches reference "Dispatcher" pink swatch
    bgClass: "bg-pink-100",
    textClass: "text-pink-900",
  },
  {
    value: "OFF",
    label: "Off",
    shortLabel: "Off",
    // Keep existing Off red styling
    bgClass: "bg-red-100",
    textClass: "text-red-900",
  },
  {
    value: "UNAVAILABLE",
    label: "Unavailable",
    shortLabel: "Unavail.",
    // Matches reference light-gray swatch
    bgClass: "bg-slate-200",
    textClass: "text-slate-700",
  },
];

export const ROSTER_BLOCK_BY_TYPE = Object.fromEntries(
  ROSTER_BLOCK_TYPES.map((block) => [block.value, block])
) as Record<RosterBlockType, RosterBlockConfig>;

export const ROSTER_SUMMARY_ROWS: Array<{
  key: RosterSummaryRowKey;
  label: string;
}> = [
  { key: "rostered", label: "Total Rostered" },
  { key: "backups", label: "Backups" },
  { key: "training", label: "Training" },
];

export type EmployeeRosterWeekRecord = {
  weekStart: string;
  publishedAt: string;
  assignments: Array<{
    dayOfWeek: number;
    blockType: RosterBlockType;
    note: string | null;
  }>;
};

export type RosterAssignmentRecord = {
  id: string;
  employeeId: string;
  dayOfWeek: number;
  blockType: RosterBlockType;
  note: string | null;
};

export type RosterWeekRecord = {
  id: string;
  weekStart: string;
  status: RosterWeekStatus;
  publishedAt: string | null;
  isDraft: boolean;
  assignments: RosterAssignmentRecord[];
  summary: Record<RosterSummaryRowKey, number[]>;
};

export function normalizeRosterWeekStart(value: string | Date): Date {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new Error("Invalid week start date.");
  }
  return getWeekStart(date);
}

export function toRosterWeekStartKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function formatRosterCellLabel(
  blockType: RosterBlockType,
  note: string | null
): string {
  const config = ROSTER_BLOCK_BY_TYPE[blockType];
  if (blockType === "TRAINING" && note?.trim()) {
    return `TRAINING/${note.trim()}`;
  }
  return config.label.toUpperCase();
}

export function computeRosterSummary(
  assignments: Array<{ dayOfWeek: number; blockType: RosterBlockType }>
): Record<RosterSummaryRowKey, number[]> {
  const summary: Record<RosterSummaryRowKey, number[]> = {
    rostered: [0, 0, 0, 0, 0, 0, 0],
    backups: [0, 0, 0, 0, 0, 0, 0],
    training: [0, 0, 0, 0, 0, 0, 0],
  };

  for (const assignment of assignments) {
    if (assignment.dayOfWeek < 0 || assignment.dayOfWeek > 6) continue;

    // Total Rostered: every active label (matches spreadsheet — excludes off/unavailable).
    if (
      assignment.blockType !== "OFF" &&
      assignment.blockType !== "UNAVAILABLE"
    ) {
      summary.rostered[assignment.dayOfWeek] += 1;
    }

    // Backups: Dispatch + Backup (client: "dispatcher and backup" both count here).
    if (
      assignment.blockType === "BACKUP" ||
      assignment.blockType === "DISPATCH"
    ) {
      summary.backups[assignment.dayOfWeek] += 1;
    }

    if (assignment.blockType === "TRAINING") {
      summary.training[assignment.dayOfWeek] += 1;
    }
  }

  return summary;
}
