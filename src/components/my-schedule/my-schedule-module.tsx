"use client";

import { Calendar, ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { apiClient } from "@/lib/api/client";
import {
  formatAppMonthDay,
  formatAppShiftTimeRange,
  formatAppTime,
  formatAppWeekday,
  formatAppDateRange,
} from "@/lib/format/date";
import { useHydrated } from "@/hooks/use-hydrated";
import {
  getWeekDays,
  getWeekStart,
  isSameCalendarDay,
  shiftOccursOnDay,
  type ShiftRecord,
} from "@/lib/shifts/types";
import {
  DEFAULT_SHIFT_TYPE,
  parseShiftDutyType,
  shiftTypeShortLabel,
} from "@/lib/shifts/shift-types";
import { cn } from "@/lib/utils";
import { MyRosterPanel } from "@/components/my-schedule/my-roster-panel";
import { TeamSchedulePanel } from "@/components/my-schedule/team-schedule-panel";

type MyScheduleModuleProps = {
  initialShifts: ShiftRecord[];
  initialWeekAnchor: string;
  employeeName: string;
  showRoster?: boolean;
};

function normalizeShift(raw: Record<string, unknown>): ShiftRecord {
  const employee = raw.employee as Record<string, unknown> | null | undefined;
  return {
    id: raw.id as string,
    tenantId: raw.tenantId as string,
    startTime: String(raw.startTime),
    endTime: String(raw.endTime),
    status: raw.status as ShiftRecord["status"],
    assignedEmployeeId: (raw.assignedEmployeeId as string | null) ?? null,
    locationId: (raw.locationId as string | null) ?? null,
    location: (raw.location as string | null) ?? null,
    notes: (raw.notes as string | null) ?? null,
    shiftType: parseShiftDutyType(raw.shiftType, DEFAULT_SHIFT_TYPE),
    breakMinutes: (raw.breakMinutes as number) ?? 0,
    isOpen: (raw.isOpen as boolean) ?? false,
    publishedAt: (raw.publishedAt as string | null) ?? null,
    isDraft: raw.isDraft === true || raw.publishedAt == null,
    createdAt: String(raw.createdAt),
    updatedAt: String(raw.updatedAt),
    employee: employee
      ? {
          id: employee.id as string,
          firstName: employee.firstName as string,
          lastName: employee.lastName as string,
          employeeCode: employee.employeeCode as string,
        }
      : null,
  };
}

export function MyScheduleModule({
  initialShifts,
  initialWeekAnchor,
  employeeName,
  showRoster = true,
}: MyScheduleModuleProps) {
  const hydrated = useHydrated();
  const [shifts, setShifts] = useState(initialShifts);
  const [weekAnchor, setWeekAnchor] = useState(() => new Date(initialWeekAnchor));

  const weekDays = useMemo(() => getWeekDays(weekAnchor), [weekAnchor]);
  const weekStart = useMemo(() => getWeekStart(weekAnchor), [weekAnchor]);
  const weekEnd = useMemo(() => {
    const end = new Date(weekStart);
    end.setDate(end.getDate() + 7);
    return end;
  }, [weekStart]);

  const weekShifts = useMemo(
    () =>
      shifts.filter((shift) => {
        const start = new Date(shift.startTime);
        return start >= weekStart && start < weekEnd;
      }),
    [shifts, weekStart, weekEnd]
  );

  const refresh = useCallback(async () => {
    const data = await apiClient<Record<string, unknown>[]>("/api/v1/shifts/me");
    setShifts(data.map(normalizeShift));
  }, []);

  const weekLabel = formatAppDateRange(weekStart, new Date(weekEnd.getTime() - 1));

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-navy">My Schedule</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Upcoming shifts and weekly roster assignments for {employeeName}.
        </p>
      </div>

      {showRoster ? (
        <MyRosterPanel initialWeekAnchor={initialWeekAnchor} />
      ) : null}

      <TeamSchedulePanel initialWeekAnchor={initialWeekAnchor} />

      <div className="rounded-xl border border-border bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Calendar className="h-5 w-5 text-orange" />
            <h3 className="text-lg font-semibold text-navy">This Week</h3>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const prev = new Date(weekAnchor);
                prev.setDate(prev.getDate() - 7);
                setWeekAnchor(prev);
              }}
              className="rounded-lg border border-border p-2 hover:bg-muted"
              aria-label="Previous week"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-[10rem] text-center text-sm font-medium text-navy">
              {weekLabel}
            </span>
            <button
              type="button"
              onClick={() => {
                const next = new Date(weekAnchor);
                next.setDate(next.getDate() + 7);
                setWeekAnchor(next);
              }}
              className="rounded-lg border border-border p-2 hover:bg-muted"
              aria-label="Next week"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setWeekAnchor(new Date());
                void refresh();
              }}
              className="rounded-lg border border-border px-3 py-2 text-xs font-medium hover:bg-muted"
            >
              Today
            </button>
          </div>
        </div>

        <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-7">
          {weekDays.map((day) => {
            const dayShifts = weekShifts.filter((s) => shiftOccursOnDay(s, day));
            const isToday = hydrated && isSameCalendarDay(day, new Date());

            return (
              <div
                key={day.toISOString()}
                className={cn(
                  "rounded-lg border border-border p-3",
                  isToday && "border-orange/40 bg-orange/5"
                )}
              >
                <p className="text-xs font-semibold uppercase text-muted-foreground">
                  {formatAppWeekday(day)}
                </p>
                <p className={cn("text-sm font-semibold", isToday ? "text-orange" : "text-navy")}>
                  {formatAppMonthDay(day)}
                </p>
                <div className="mt-2 space-y-2">
                  {dayShifts.length === 0 ? (
                    <p className="text-xs text-muted-foreground">Off</p>
                  ) : (
                    dayShifts.map((shift) => (
                      <div key={shift.id} className="rounded-md bg-canvas p-2 text-xs">
                        <p className="font-medium text-navy">
                          {formatAppTime(shift.startTime)} – {formatAppTime(shift.endTime)}
                        </p>
                        <p className="mt-1 font-medium text-sky-800">
                          {shiftTypeShortLabel(shift.shiftType)}
                        </p>
                        {shift.location && (
                          <p className="mt-1 text-muted-foreground">{shift.location}</p>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="rounded-xl border border-border bg-white shadow-sm">
        <div className="border-b border-border p-4">
          <h3 className="text-lg font-semibold text-navy">All Upcoming Shifts</h3>
        </div>
        <div className="divide-y divide-border">
          {shifts.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">
              No shifts assigned yet. Browse the Shift Marketplace to claim open shifts.
            </p>
          ) : (
            shifts.map((shift) => (
              <div key={shift.id} className="flex flex-col gap-1 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-medium text-navy">
                    {formatAppShiftTimeRange(shift.startTime, shift.endTime)}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {shiftTypeShortLabel(shift.shiftType)}
                    {" · "}
                    {shift.location || "Location TBD"}
                  </p>
                </div>
                <span className="inline-flex w-fit rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-800">
                  {shift.status}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
