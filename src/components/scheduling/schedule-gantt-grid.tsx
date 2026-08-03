"use client";

import { useMemo } from "react";
import { EmployeeHoursMeta } from "@/components/scheduling/employee-hours-meta";
import { ShiftConflictStripe } from "@/components/scheduling/shift-conflict-badges";
import { formatAppMonthDay, formatAppTime, formatAppWeekday } from "@/lib/format/date";
import type { ScheduleConflict } from "@/lib/scheduling/calendar-overlays";
import type { EmployeeHoursSummaryMap } from "@/lib/scheduling/employee-hours-summary.shared";
import {
  TIMELINE_END_MINUTES,
  TIMELINE_START_MINUTES,
  TIMELINE_TOTAL_MINUTES,
  formatTimelineHour,
} from "@/lib/shifts/drag-scheduling";
import {
  shiftTypeClasses,
  shiftTypeShortLabel,
} from "@/lib/shifts/shift-types";
import {
  isSameCalendarDay,
  SHIFT_STATUS_STYLES,
  type AssignableShiftEmployee,
  type ShiftRecord,
} from "@/lib/shifts/types";
import { cn } from "@/lib/utils";

type ScheduleGanttGridProps = {
  scope: "day" | "week";
  weekDays: Date[];
  dayAnchor: Date;
  employees: AssignableShiftEmployee[];
  shifts: ShiftRecord[];
  hoursByEmployeeId: EmployeeHoursSummaryMap;
  conflictByShiftId: Map<string, ScheduleConflict[]>;
  canManage: boolean;
  hydrated: boolean;
  onEditShift: (shift: ShiftRecord) => void;
  onCreateAtCell?: (employeeId: string | null, day: Date) => void;
};

const UNASSIGNED_ROW_ID = "__unassigned__";
const DAILY_ROW_HEIGHT = 88;
const WEEKLY_CELL_MIN_HEIGHT = 72;

function shiftsForEmployeeOnDay(
  shifts: ShiftRecord[],
  employeeId: string | null,
  day: Date
): ShiftRecord[] {
  return shifts.filter((shift) => {
    if (employeeId === null) {
      if (shift.assignedEmployeeId) return false;
    } else if (shift.assignedEmployeeId !== employeeId) {
      return false;
    }
    return isSameCalendarDay(new Date(shift.startTime), day);
  });
}

function barPosition(start: Date, end: Date): { left: number; width: number } {
  const startMinutes = start.getHours() * 60 + start.getMinutes();
  const endMinutes = end.getHours() * 60 + end.getMinutes();
  const left = ((startMinutes - TIMELINE_START_MINUTES) / TIMELINE_TOTAL_MINUTES) * 100;
  const width = Math.max(
    ((endMinutes - startMinutes) / TIMELINE_TOTAL_MINUTES) * 100,
    4
  );
  return { left: Math.max(0, left), width };
}

export function ScheduleGanttGrid({
  scope,
  weekDays,
  dayAnchor,
  employees,
  shifts,
  hoursByEmployeeId,
  conflictByShiftId,
  canManage,
  hydrated,
  onEditShift,
  onCreateAtCell,
}: ScheduleGanttGridProps) {
  const hourMarks = useMemo(() => {
    const marks: number[] = [];
    for (let m = TIMELINE_START_MINUTES; m <= TIMELINE_END_MINUTES; m += 60) {
      marks.push(m);
    }
    return marks;
  }, []);

  const rows = useMemo(
    () => [
      ...employees.map((employee) => ({
        id: employee.id,
        label: employee.label,
        code: employee.employeeCode,
      })),
      { id: UNASSIGNED_ROW_ID, label: "Unassigned", code: "" },
    ],
    [employees]
  );

  const activeDay = scope === "day" ? dayAnchor : null;
  const isToday = (day: Date) => hydrated && isSameCalendarDay(day, new Date());

  if (scope === "week") {
    return (
      <div className="overflow-x-auto p-4">
        <p className="mb-3 text-xs text-muted-foreground">
          {canManage
            ? "Click an empty cell to add a shift, or click a shift to edit or delete."
            : "One row per employee, columns are days. Click a shift for details."}
        </p>
        <div className="min-w-[920px] rounded-lg border border-border">
          <div
            className="grid border-b border-border bg-white"
            style={{ gridTemplateColumns: `210px repeat(${weekDays.length}, minmax(0, 1fr))` }}
          >
            <div className="border-r border-border px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Employee
            </div>
            {weekDays.map((day) => (
              <div
                key={day.toISOString()}
                className={cn(
                  "border-r border-border px-2 py-2 text-center last:border-r-0",
                  isToday(day) && "bg-orange/5"
                )}
              >
                <p className="text-[10px] font-semibold uppercase text-muted-foreground">
                  {formatAppWeekday(day)}
                </p>
                <p className={cn("text-sm font-semibold", isToday(day) ? "text-orange" : "text-navy")}>
                  {formatAppMonthDay(day)}
                </p>
              </div>
            ))}
          </div>

          {rows.map((row) => (
            <div
              key={row.id}
              className="grid border-b border-border last:border-b-0"
              style={{ gridTemplateColumns: `210px repeat(${weekDays.length}, minmax(0, 1fr))` }}
            >
              <div className="flex flex-col justify-center border-r border-border bg-canvas/30 px-3 py-2">
                <p className="truncate text-sm font-medium text-navy">{row.label}</p>
                {row.code ? (
                  <p className="truncate text-[10px] text-muted-foreground">{row.code}</p>
                ) : null}
                {row.id !== UNASSIGNED_ROW_ID ? (
                  <EmployeeHoursMeta
                    summary={hoursByEmployeeId[row.id]}
                    compact
                  />
                ) : null}
              </div>
              {weekDays.map((day) => {
                const employeeId = row.id === UNASSIGNED_ROW_ID ? null : row.id;
                const dayShifts = shiftsForEmployeeOnDay(shifts, employeeId, day);

                return (
                  <div
                    key={`${row.id}-${day.toISOString()}`}
                    role={canManage && onCreateAtCell ? "button" : undefined}
                    tabIndex={canManage && onCreateAtCell ? 0 : undefined}
                    onClick={() => {
                      if (!canManage || !onCreateAtCell) return;
                      onCreateAtCell(employeeId, day);
                    }}
                    onKeyDown={(event) => {
                      if (!canManage || !onCreateAtCell) return;
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        onCreateAtCell(employeeId, day);
                      }
                    }}
                    className={cn(
                      "space-y-1 border-r border-border p-1 last:border-r-0",
                      isToday(day) && "bg-orange/[0.03]",
                      canManage &&
                        onCreateAtCell &&
                        "cursor-pointer transition-colors hover:bg-muted/40"
                    )}
                    style={{ minHeight: WEEKLY_CELL_MIN_HEIGHT }}
                    title={
                      canManage && onCreateAtCell
                        ? "Click to add a shift for this employee and day"
                        : undefined
                    }
                  >
                    {dayShifts.map((shift) => {
                      const start = new Date(shift.startTime);
                      const end = new Date(shift.endTime);
                      const conflicts = conflictByShiftId.get(shift.id) ?? [];

                      return (
                        <button
                          key={shift.id}
                          type="button"
                          data-shift
                          onClick={(event) => {
                            event.stopPropagation();
                            onEditShift(shift);
                          }}
                          className={cn(
                            "relative w-full overflow-hidden rounded border bg-white px-1.5 py-1 text-left text-[10px] leading-tight shadow-sm transition-colors hover:bg-muted/40",
                            shift.isDraft ? "border-dashed border-amber-300" : "border-orange/30",
                            conflicts.length > 0 && "ring-1 ring-red-400"
                          )}
                        >
                          <ShiftConflictStripe conflicts={conflicts} />
                          <p className="font-semibold text-navy">
                            {formatAppTime(start)} – {formatAppTime(end)}
                          </p>
                          <span
                            className={cn(
                              "mt-0.5 inline-flex rounded px-1 py-0.5 text-[9px] font-semibold",
                              shiftTypeClasses(shift.shiftType).bgClass,
                              shiftTypeClasses(shift.shiftType).textClass
                            )}
                          >
                            {shiftTypeShortLabel(shift.shiftType)}
                          </span>
                          {shift.location ? (
                            <p className="truncate text-navy/70">{shift.location}</p>
                          ) : null}
                          <span
                            className={cn(
                              "mt-0.5 inline-flex rounded px-1 py-0.5 text-[9px] font-medium",
                              SHIFT_STATUS_STYLES[shift.status]
                            )}
                          >
                            {shift.isDraft ? "Draft" : shift.status}
                          </span>
                        </button>
                      );
                    })}
                    {canManage && dayShifts.length === 0 ? (
                      <p className="px-1 py-2 text-center text-[10px] text-muted-foreground/70">
                        + Add
                      </p>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto p-4">
      <p className="mb-3 text-xs text-muted-foreground">
        Daily Gantt — employee rows with time-of-day bars for{" "}
        <span className="font-medium text-navy">
          {formatAppWeekday(dayAnchor)}, {formatAppMonthDay(dayAnchor)}
        </span>
        {canManage ? ". Click an empty row to add a shift." : "."}
      </p>
      <div className="min-w-[920px] rounded-lg border border-border">
        <div
          className="grid border-b border-border bg-white"
          style={{ gridTemplateColumns: "210px 1fr" }}
        >
          <div className="border-r border-border px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Employee
          </div>
          <div className="relative border-r border-border" style={{ height: 28 }}>
            {hourMarks.map((minutes) => {
              const left = ((minutes - TIMELINE_START_MINUTES) / TIMELINE_TOTAL_MINUTES) * 100;
              return (
                <div
                  key={minutes}
                  className="absolute top-0 -translate-x-1/2 text-[10px] text-muted-foreground"
                  style={{ left: `${left}%` }}
                >
                  {formatTimelineHour(minutes)}
                </div>
              );
            })}
          </div>
        </div>

        {rows.map((row) => {
          const employeeId = row.id === UNASSIGNED_ROW_ID ? null : row.id;
          const dayShifts = activeDay
            ? shiftsForEmployeeOnDay(shifts, employeeId, activeDay)
            : [];

          return (
            <div
              key={row.id}
              className="grid border-b border-border last:border-b-0"
              style={{ gridTemplateColumns: "210px 1fr" }}
            >
              <div className="flex flex-col justify-center border-r border-border bg-canvas/30 px-3 py-2">
                <p className="truncate text-sm font-medium text-navy">{row.label}</p>
                {row.code ? (
                  <p className="truncate text-[10px] text-muted-foreground">{row.code}</p>
                ) : null}
                {row.id !== UNASSIGNED_ROW_ID ? (
                  <EmployeeHoursMeta
                    summary={hoursByEmployeeId[row.id]}
                    compact
                  />
                ) : null}
              </div>
              <div
                role={canManage && onCreateAtCell && activeDay ? "button" : undefined}
                tabIndex={canManage && onCreateAtCell && activeDay ? 0 : undefined}
                onClick={() => {
                  if (!canManage || !onCreateAtCell || !activeDay) return;
                  onCreateAtCell(employeeId, activeDay);
                }}
                onKeyDown={(event) => {
                  if (!canManage || !onCreateAtCell || !activeDay) return;
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onCreateAtCell(employeeId, activeDay);
                  }
                }}
                className={cn(
                  "relative border-r border-border bg-white",
                  canManage &&
                    onCreateAtCell &&
                    "cursor-pointer transition-colors hover:bg-muted/30"
                )}
                style={{ height: DAILY_ROW_HEIGHT }}
                title={
                  canManage && onCreateAtCell
                    ? "Click to add a shift for this employee"
                    : undefined
                }
              >
                {hourMarks.map((minutes) => {
                  const left = ((minutes - TIMELINE_START_MINUTES) / TIMELINE_TOTAL_MINUTES) * 100;
                  return (
                    <div
                      key={minutes}
                      className="pointer-events-none absolute inset-y-0 border-l border-border/50"
                      style={{ left: `${left}%` }}
                    />
                  );
                })}
                {dayShifts.map((shift) => {
                  const start = new Date(shift.startTime);
                  const end = new Date(shift.endTime);
                  const conflicts = conflictByShiftId.get(shift.id) ?? [];
                  const { left, width } = barPosition(start, end);

                  return (
                    <button
                      key={shift.id}
                      type="button"
                      data-shift
                      onClick={(event) => {
                        event.stopPropagation();
                        onEditShift(shift);
                      }}
                      className={cn(
                        "absolute top-1 bottom-1 overflow-hidden rounded border bg-white px-1.5 py-0.5 text-left text-[10px] leading-tight shadow-sm transition-colors hover:bg-muted/40",
                        shift.isDraft ? "border-dashed border-amber-300" : "border-orange/30",
                        conflicts.length > 0 && "ring-1 ring-red-400"
                      )}
                      style={{ left: `${left}%`, width: `${width}%` }}
                      title={`${formatAppTime(start)} – ${formatAppTime(end)} · ${shiftTypeShortLabel(shift.shiftType)}`}
                    >
                      <ShiftConflictStripe conflicts={conflicts} />
                      <p className="truncate font-semibold text-navy">
                        {formatAppTime(start)} – {formatAppTime(end)}
                      </p>
                      <p className="truncate text-navy/70">
                        {shiftTypeShortLabel(shift.shiftType)}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
