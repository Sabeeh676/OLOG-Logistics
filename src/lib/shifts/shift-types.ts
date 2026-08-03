import type { RosterBlockType } from "@/generated/prisma/client";
import { ROSTER_BLOCK_BY_TYPE, ROSTER_BLOCK_TYPES } from "@/lib/roster/types";

/** Working duty types on permanent schedules (excludes Off / Unavailable). */
export const WORK_SHIFT_TYPES = ROSTER_BLOCK_TYPES.filter(
  (block) => block.value !== "OFF" && block.value !== "UNAVAILABLE"
);

/** All duty types selectable on weekly shifts (includes Off / Unavailable). */
export const SHIFT_DUTY_TYPES = ROSTER_BLOCK_TYPES;

export type WorkShiftType = (typeof WORK_SHIFT_TYPES)[number]["value"];
export type ShiftDutyType = RosterBlockType;

export const DEFAULT_SHIFT_TYPE: WorkShiftType = "STANDARD_PARCEL";

export const WORK_SHIFT_TYPE_VALUES = WORK_SHIFT_TYPES.map(
  (block) => block.value
) as [WorkShiftType, ...WorkShiftType[]];

export const SHIFT_DUTY_TYPE_VALUES = SHIFT_DUTY_TYPES.map(
  (block) => block.value
) as [ShiftDutyType, ...ShiftDutyType[]];

export function isWorkShiftType(value: unknown): value is WorkShiftType {
  return (
    typeof value === "string" &&
    WORK_SHIFT_TYPE_VALUES.includes(value as WorkShiftType)
  );
}

export function isShiftDutyType(value: unknown): value is ShiftDutyType {
  return (
    typeof value === "string" &&
    SHIFT_DUTY_TYPE_VALUES.includes(value as ShiftDutyType)
  );
}

export function parseWorkShiftType(
  value: unknown,
  fallback: WorkShiftType = DEFAULT_SHIFT_TYPE
): WorkShiftType {
  return isWorkShiftType(value) ? value : fallback;
}

export function parseShiftDutyType(
  value: unknown,
  fallback: ShiftDutyType = DEFAULT_SHIFT_TYPE
): ShiftDutyType {
  return isShiftDutyType(value) ? value : fallback;
}

export function shiftTypeLabel(value: RosterBlockType | string | null | undefined): string {
  if (!value) return ROSTER_BLOCK_BY_TYPE[DEFAULT_SHIFT_TYPE].label;
  return ROSTER_BLOCK_BY_TYPE[value as RosterBlockType]?.label ?? String(value);
}

export function shiftTypeShortLabel(
  value: RosterBlockType | string | null | undefined
): string {
  if (!value) return ROSTER_BLOCK_BY_TYPE[DEFAULT_SHIFT_TYPE].shortLabel;
  return (
    ROSTER_BLOCK_BY_TYPE[value as RosterBlockType]?.shortLabel ?? String(value)
  );
}

export function shiftTypeClasses(
  value: RosterBlockType | string | null | undefined
): { bgClass: string; textClass: string } {
  const key = isShiftDutyType(value) ? value : DEFAULT_SHIFT_TYPE;
  const config = ROSTER_BLOCK_BY_TYPE[key];
  return { bgClass: config.bgClass, textClass: config.textClass };
}
