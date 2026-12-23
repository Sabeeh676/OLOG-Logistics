import type { CoachingSeverityColorId, CoachingSeverityLevelRecord } from "@/lib/ops-settings/types";

function level(
  id: string,
  label: string,
  colorId: CoachingSeverityColorId
): CoachingSeverityLevelRecord {
  return { id, label, colorId, builtIn: true, archived: false };
}

export function createDefaultSeverityLevels(): CoachingSeverityLevelRecord[] {
  return [
    level("coaching", "Coaching", "teal"),
    level("verbal-warning", "Verbal Warning", "amber"),
    level("written-warning", "Written Warning", "orange"),
    level("final-warning", "Final Warning", "red"),
    level("termination", "Termination", "maroon"),
  ];
}

export const SEVERITY_COLOR_OPTIONS: Array<{
  id: CoachingSeverityColorId;
  dotClass: string;
  badgeClass: string;
}> = [
  { id: "teal", dotClass: "bg-teal-400", badgeClass: "bg-teal-100 text-teal-800" },
  { id: "blue", dotClass: "bg-sky-400", badgeClass: "bg-sky-100 text-sky-800" },
  { id: "green", dotClass: "bg-emerald-400", badgeClass: "bg-emerald-100 text-emerald-800" },
  { id: "amber", dotClass: "bg-amber-400", badgeClass: "bg-amber-100 text-amber-900" },
  { id: "orange", dotClass: "bg-orange-400", badgeClass: "bg-orange-100 text-orange-900" },
  { id: "red", dotClass: "bg-red-500", badgeClass: "bg-red-100 text-red-800" },
  { id: "maroon", dotClass: "bg-rose-900", badgeClass: "bg-rose-100 text-rose-950" },
  { id: "purple", dotClass: "bg-violet-500", badgeClass: "bg-violet-100 text-violet-900" },
  { id: "slate", dotClass: "bg-slate-500", badgeClass: "bg-slate-100 text-slate-800" },
];

export function severityBadgeClass(colorId: CoachingSeverityColorId): string {
  return (
    SEVERITY_COLOR_OPTIONS.find((option) => option.id === colorId)?.badgeClass ??
    "bg-slate-100 text-slate-800"
  );
}