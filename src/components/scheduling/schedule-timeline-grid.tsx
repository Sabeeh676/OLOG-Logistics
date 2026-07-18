"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { formatFullName } from "@/lib/employees/types";
import { formatAppMonthDay, formatAppWeekday } from "@/lib/format/date";
import {
  formatTimelineHour,
  isShiftDraggable,
  minutesFromTimelineY,
  PIXELS_PER_HOUR,
  resizeShiftEnd,
  setTimeOnDay,
  shiftDurationMinutes,
  TIMELINE_END_MINUTES,
  TIMELINE_START_MINUTES,
  TIMELINE_TOTAL_MINUTES,
  timelineHeightPercent,
  timelineTopPercent,
} from "@/lib/shifts/drag-scheduling";
import {
  minutesToDateOnDay,
  overlayBlocksForEmployeeOnDay,
  type ScheduleConflict,
  type ScheduleOverlayBlock,
} from "@/lib/scheduling/calendar-overlays";
import {
  ShiftConflictBadges,
  ShiftConflictStripe,
} from "@/components/scheduling/shift-conflict-badges";
import {
  shiftTypeClasses,
  shiftTypeShortLabel,
} from "@/lib/shifts/shift-types";
import {
  isSameCalendarDay,
  SHIFT_STATUS_STYLES,
  type ShiftRecord,
} from "@/lib/shifts/types";
import { cn } from "@/lib/utils";

type ScheduleTimelineGridProps = {
  weekDays: Date[];
  shifts: ShiftRecord[];
  overlayBlocks: ScheduleOverlayBlock[];
  conflictByShiftId: Map<string, ScheduleConflict[]>;
  canManage: boolean;
  hydrated: boolean;
  savingShiftId: string | null;
  onReschedule: (
    shiftId: string,
    times: { startTime: string; endTime: string }
  ) => Promise<void>;
  onEditShift: (shift: ShiftRecord) => void;
};

type DragMode =
  | { kind: "move"; shiftId: string; original: ShiftRecord }
  | { kind: "resize"; shiftId: string; original: ShiftRecord };

const GRID_HEIGHT = (TIMELINE_TOTAL_MINUTES / 60) * PIXELS_PER_HOUR;

export function ScheduleTimelineGrid({
  weekDays,
  shifts,
  overlayBlocks,
  conflictByShiftId,
  canManage,
  hydrated,
  savingShiftId,
  onReschedule,
  onEditShift,
}: ScheduleTimelineGridProps) {
  const gridRef = useRef<HTMLDivElement>(null);
  const [dragMode, setDragMode] = useState<DragMode | null>(null);
  const [preview, setPreview] = useState<Record<string, { startTime: string; endTime: string }>>(
    {}
  );
  const [activeDayIndex, setActiveDayIndex] = useState<number | null>(null);

  const hourMarks = useMemo(() => {
    const marks: number[] = [];
    for (let m = TIMELINE_START_MINUTES; m <= TIMELINE_END_MINUTES; m += 60) {
      marks.push(m);
    }
    return marks;
  }, []);

  const getShiftTimes = useCallback(
    (shift: ShiftRecord) => preview[shift.id] ?? { startTime: shift.startTime, endTime: shift.endTime },
    [preview]
  );

  const resolveDayIndexFromPointer = useCallback((clientX: number): number | null => {
    const grid = gridRef.current;
    if (!grid) return null;
    const dayColumns = grid.querySelectorAll<HTMLElement>("[data-day-column]");
    for (let index = 0; index < dayColumns.length; index += 1) {
      const rect = dayColumns[index].getBoundingClientRect();
      if (clientX >= rect.left && clientX <= rect.right) {
        return index;
      }
    }
    return null;
  }, []);

  const handlePointerMove = useCallback(
    (event: PointerEvent) => {
      if (!dragMode || !canManage) return;

      const dayIndex = resolveDayIndexFromPointer(event.clientX);
      setActiveDayIndex(dayIndex);

      const column = gridRef.current?.querySelectorAll<HTMLElement>("[data-day-column]")[
        dayIndex ?? 0
      ];
      if (!column) return;

      const rect = column.getBoundingClientRect();
      const y = event.clientY - rect.top;

      if (dragMode.kind === "resize") {
        const endMinutes = minutesFromTimelineY(y, GRID_HEIGHT, new Date(dragMode.original.startTime));
        const next = resizeShiftEnd(dragMode.original, endMinutes);
        setPreview((current) => ({ ...current, [dragMode.shiftId]: next }));
        return;
      }

      const targetDay = dayIndex !== null ? weekDays[dayIndex] : weekDays[0];
      if (!targetDay) return;

      const duration = shiftDurationMinutes(
        new Date(dragMode.original.startTime),
        new Date(dragMode.original.endTime)
      );
      const startMinutes = minutesFromTimelineY(y, GRID_HEIGHT, targetDay);
      const newStart = setTimeOnDay(targetDay, startMinutes);
      const newEnd = new Date(newStart.getTime() + duration * 60_000);

      setPreview((current) => ({
        ...current,
        [dragMode.shiftId]: {
          startTime: newStart.toISOString(),
          endTime: newEnd.toISOString(),
        },
      }));
    },
    [canManage, dragMode, resolveDayIndexFromPointer, weekDays]
  );

  const handlePointerUp = useCallback(async () => {
    if (!dragMode) return;

    const shiftId = dragMode.shiftId;
    const next = preview[shiftId];
    setDragMode(null);
    setActiveDayIndex(null);

    if (!next) {
      setPreview((current) => {
        const copy = { ...current };
        delete copy[shiftId];
        return copy;
      });
      return;
    }

    const changed =
      next.startTime !== dragMode.original.startTime ||
      next.endTime !== dragMode.original.endTime;

    setPreview((current) => {
      const copy = { ...current };
      delete copy[shiftId];
      return copy;
    });

    if (changed) {
      await onReschedule(shiftId, next);
    }
  }, [dragMode, onReschedule, preview]);

  const startMove = useCallback(
    (event: React.PointerEvent, shift: ShiftRecord, columnIndex: number) => {
      if (!canManage || !isShiftDraggable(shift.status)) return;
      event.preventDefault();
      setDragMode({ kind: "move", shiftId: shift.id, original: shift });
      setActiveDayIndex(columnIndex);

      const onMove = (e: PointerEvent) => handlePointerMove(e);
      const onUp = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        void handlePointerUp();
      };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    },
    [canManage, handlePointerMove, handlePointerUp]
  );

  const startResize = useCallback(
    (event: React.PointerEvent, shift: ShiftRecord) => {
      if (!canManage || !isShiftDraggable(shift.status)) return;
      event.preventDefault();
      event.stopPropagation();
      setDragMode({ kind: "resize", shiftId: shift.id, original: shift });

      const onMove = (e: PointerEvent) => handlePointerMove(e);
      const onUp = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        void handlePointerUp();
      };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    },
    [canManage, handlePointerMove, handlePointerUp]
  );

  return (
    <div className="overflow-x-auto p-4">
      {canManage && (
        <p className="mb-3 text-xs text-muted-foreground">
          Drag shifts to move time or day. Purple = leave, grey stripes = unavailability.
          Hover a shift for conflict details; colored stripe shows hidden overlays beneath.
        </p>
      )}

      <div
        ref={gridRef}
        className="min-w-[920px] rounded-lg border border-border bg-canvas/30"
      >
        <div className="grid grid-cols-[56px_repeat(7,minmax(0,1fr))] border-b border-border bg-white">
          <div />
          {weekDays.map((day) => {
            const isToday = hydrated && isSameCalendarDay(day, new Date());
            return (
              <div
                key={day.toISOString()}
                className={cn(
                  "border-l border-border px-2 py-2 text-center",
                  isToday && "bg-orange/5"
                )}
              >
                <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  {formatAppWeekday(day)}
                </p>
                <p className={cn("text-sm font-semibold", isToday ? "text-orange" : "text-navy")}>
                  {formatAppMonthDay(day)}
                </p>
              </div>
            );
          })}
        </div>

        <div className="grid grid-cols-[56px_repeat(7,minmax(0,1fr))]">
          <div className="relative border-r border-border bg-white" style={{ height: GRID_HEIGHT }}>
            {hourMarks.map((minutes) => {
              const top = ((minutes - TIMELINE_START_MINUTES) / TIMELINE_TOTAL_MINUTES) * 100;
              return (
                <div
                  key={minutes}
                  className="absolute right-1 -translate-y-1/2 text-[10px] text-muted-foreground"
                  style={{ top: `${top}%` }}
                >
                  {formatTimelineHour(minutes)}
                </div>
              );
            })}
          </div>

          {weekDays.map((day, dayIndex) => {
            const dayShifts = shifts.filter((shift) => {
              const times = getShiftTimes(shift);
              return isSameCalendarDay(new Date(times.startTime), day);
            });
            const dayOverlays = overlayBlocks.filter((block) =>
              isSameCalendarDay(block.day, day)
            );
            const isToday = hydrated && isSameCalendarDay(day, new Date());
            const isDropTarget = activeDayIndex === dayIndex && dragMode?.kind === "move";

            return (
              <div
                key={day.toISOString()}
                data-day-column
                className={cn(
                  "relative border-l border-border",
                  isToday && "bg-orange/[0.03]",
                  isDropTarget && "bg-orange/10"
                )}
                style={{ height: GRID_HEIGHT }}
              >
                {hourMarks.map((minutes) => {
                  const top = ((minutes - TIMELINE_START_MINUTES) / TIMELINE_TOTAL_MINUTES) * 100;
                  return (
                    <div
                      key={minutes}
                      className="pointer-events-none absolute inset-x-0 border-t border-border/60"
                      style={{ top: `${top}%` }}
                    />
                  );
                })}

                {dayOverlays.map((block) => {
                  const start = minutesToDateOnDay(block.day, block.startMinutes);
                  const end = minutesToDateOnDay(block.day, block.endMinutes);
                  const isLeave = block.kind === "leave";

                  return (
                    <div
                      key={block.id}
                      className={cn(
                        "pointer-events-auto absolute inset-x-0.5 z-[5] cursor-help overflow-hidden rounded-sm border px-1 py-0.5 text-[9px] leading-tight opacity-90",
                        isLeave
                          ? "border-violet-300 bg-violet-100/90 text-violet-900"
                          : "border-slate-400 bg-[repeating-linear-gradient(-45deg,#f1f5f9,#f1f5f9_4px,#e2e8f0_4px,#e2e8f0_8px)] text-slate-700"
                      )}
                      style={{
                        top: `${timelineTopPercent(start)}%`,
                        height: `${Math.max(timelineHeightPercent(start, end), 3)}%`,
                      }}
                      title={
                        block.notes
                          ? `${block.employeeName}: ${block.label} (${formatMinutes(block.startMinutes)}–${formatMinutes(block.endMinutes)})\n${block.notes}`
                          : `${block.employeeName}: ${block.label} (${formatMinutes(block.startMinutes)}–${formatMinutes(block.endMinutes)})`
                      }
                    >
                      <p className="truncate font-medium">{block.employeeName}</p>
                      <p className="truncate opacity-80">{block.label}</p>
                    </div>
                  );
                })}

                {dayShifts.map((shift) => {
                  const times = getShiftTimes(shift);
                  const start = new Date(times.startTime);
                  const end = new Date(times.endTime);
                  const draggable = canManage && isShiftDraggable(shift.status);
                  const isSaving = savingShiftId === shift.id;
                  const isDragging = dragMode?.shiftId === shift.id;
                  const conflicts = conflictByShiftId.get(shift.id) ?? [];
                  const hasConflict = conflicts.length > 0;
                  const employeeOverlays = shift.assignedEmployeeId
                    ? overlayBlocksForEmployeeOnDay(
                        shift.assignedEmployeeId,
                        day,
                        overlayBlocks
                      )
                    : [];
                  const tooltipLines = [
                    ...conflicts.map((c) => c.message),
                    ...employeeOverlays
                      .filter(
                        (block) =>
                          !conflicts.some(
                            (c) =>
                              (c.kind === "leave" && block.kind === "leave") ||
                              (c.kind === "unavailable" && block.kind === "unavailable")
                          )
                      )
                      .map((block) =>
                        block.notes
                          ? `${block.employeeName}: ${block.label} — ${block.notes}`
                          : `${block.employeeName}: ${block.label}`
                      ),
                  ];

                  return (
                    <div
                      key={shift.id}
                      className={cn(
                        "absolute inset-x-1 z-10 overflow-hidden rounded-md border bg-white shadow-sm",
                        shift.isDraft ? "border-amber-300 border-dashed" : "border-orange/30",
                        hasConflict && "ring-2 ring-red-500",
                        draggable && "cursor-grab active:cursor-grabbing",
                        isDragging && "z-20 opacity-95 shadow-md ring-2 ring-orange",
                        isSaving && "opacity-60"
                      )}
                      style={{
                        top: `${timelineTopPercent(start)}%`,
                        height: `${Math.max(timelineHeightPercent(start, end), 3)}%`,
                      }}
                      title={tooltipLines.length > 0 ? tooltipLines.join("\n") : undefined}
                      onPointerDown={(event) => startMove(event, shift, dayIndex)}
                      onDoubleClick={() => onEditShift(shift)}
                    >
                      <ShiftConflictStripe conflicts={conflicts} />
                      <div className="flex h-full flex-col px-1.5 py-1 text-[10px] leading-tight">
                        <p className="font-semibold text-navy">
                          {new Date(times.startTime).toLocaleTimeString([], {
                            hour: "numeric",
                            minute: "2-digit",
                          })}
                          {" – "}
                          {new Date(times.endTime).toLocaleTimeString([], {
                            hour: "numeric",
                            minute: "2-digit",
                          })}
                        </p>
                        <p className="truncate text-navy/80">
                          {shift.employee
                            ? formatFullName(shift.employee.firstName, shift.employee.lastName)
                            : "Unassigned"}
                        </p>
                        <span
                          className={cn(
                            "inline-flex w-fit rounded-full px-1.5 py-0.5 text-[9px] font-semibold",
                            shiftTypeClasses(shift.shiftType).bgClass,
                            shiftTypeClasses(shift.shiftType).textClass
                          )}
                        >
                          {shiftTypeShortLabel(shift.shiftType)}
                        </span>
                        {shift.location && (
                          <p className="truncate text-muted-foreground">{shift.location}</p>
                        )}
                        {shift.isDraft && (
                          <span className="inline-flex w-fit rounded-full bg-amber-50 px-1.5 py-0.5 text-[9px] font-medium text-amber-800">
                            Draft
                          </span>
                        )}
                        {hasConflict && (
                          <ShiftConflictBadges conflicts={conflicts} className="mt-0.5" />
                        )}
                        <span
                          className={cn(
                            "mt-auto inline-flex w-fit rounded-full px-1.5 py-0.5 text-[9px] font-medium",
                            SHIFT_STATUS_STYLES[shift.status]
                          )}
                        >
                          {shift.status}
                        </span>
                      </div>

                      {draggable && (
                        <div
                          role="separator"
                          aria-label="Resize shift"
                          className="absolute inset-x-0 bottom-0 h-2 cursor-ns-resize bg-orange/20 hover:bg-orange/40"
                          onPointerDown={(event) => startResize(event, shift)}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function formatMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const hour = h % 12 === 0 ? 12 : h % 12;
  const suffix = h < 12 ? "AM" : "PM";
  return `${hour}:${String(m).padStart(2, "0")} ${suffix}`;
}
