"use client";

import { ChevronLeft, ChevronRight, Repeat, Users } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { apiClient } from "@/lib/api/client";
import {
  formatAppDateRange,
  formatAppMonthDay,
  formatAppTime,
  formatAppWeekday,
} from "@/lib/format/date";
import { formatFullName } from "@/lib/employees/types";
import { useHydrated } from "@/hooks/use-hydrated";
import {
  getWeekDays,
  getWeekStart,
  isSameCalendarDay,
} from "@/lib/shifts/types";
import type { TeamScheduleShift } from "@/lib/shifts/team-schedule";
import { cn } from "@/lib/utils";

type TeamScheduleResponse = {
  weekStart: string;
  employeeId: string;
  shifts: TeamScheduleShift[];
};

type TeamSchedulePanelProps = {
  initialWeekAnchor: string;
};

export function TeamSchedulePanel({ initialWeekAnchor }: TeamSchedulePanelProps) {
  const hydrated = useHydrated();
  const [weekAnchor, setWeekAnchor] = useState(() => new Date(initialWeekAnchor));
  const [data, setData] = useState<TeamScheduleResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [swapTargetId, setSwapTargetId] = useState<string | null>(null);
  const [swapMyShiftId, setSwapMyShiftId] = useState("");
  const [swapBusy, setSwapBusy] = useState(false);
  const [swapMessage, setSwapMessage] = useState("");

  const weekDays = useMemo(() => getWeekDays(weekAnchor), [weekAnchor]);
  const weekStart = useMemo(() => getWeekStart(weekAnchor), [weekAnchor]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await apiClient<TeamScheduleResponse>(
        `/api/v1/shifts/team-schedule?weekStart=${encodeURIComponent(weekStart.toISOString())}`
      );
      setData(response);
    } catch (err) {
      setData(null);
      setError(err instanceof Error ? err.message : "Failed to load team schedule.");
    } finally {
      setLoading(false);
    }
  }, [weekStart]);

  useEffect(() => {
    void load();
  }, [load]);

  const weekLabel = formatAppDateRange(weekStart, weekDays[6]!);
  const myEmployeeId = data?.employeeId ?? "";
  const shifts = data?.shifts ?? [];

  const myUpcomingShifts = useMemo(
    () =>
      shifts.filter(
        (shift) =>
          shift.employee.id === myEmployeeId &&
          new Date(shift.startTime).getTime() >= Date.now()
      ),
    [shifts, myEmployeeId]
  );

  const swapTarget = swapTargetId
    ? shifts.find((shift) => shift.id === swapTargetId) ?? null
    : null;

  async function submitSwap() {
    if (!swapTargetId || !swapMyShiftId) {
      return;
    }

    setSwapBusy(true);
    setSwapMessage("");
    try {
      await apiClient("/api/v1/shift-marketplace/swaps", {
        method: "POST",
        body: JSON.stringify({
          requesterShiftId: swapMyShiftId,
          targetShiftId: swapTargetId,
        }),
      });
      setSwapMessage("Swap request submitted — pending supervisor approval.");
      setSwapTargetId(null);
      setSwapMyShiftId("");
    } catch (err) {
      setSwapMessage(err instanceof Error ? err.message : "Could not submit swap request.");
    } finally {
      setSwapBusy(false);
    }
  }

  return (
    <div className="rounded-xl border border-border bg-white shadow-sm">
      <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <Users className="h-5 w-5 text-orange" />
          <div>
            <h3 className="text-lg font-semibold text-navy">Team Schedule</h3>
            <p className="text-xs text-muted-foreground">
              See colleagues&apos; published shifts and request a swap
            </p>
          </div>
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
            }}
            className="rounded-lg border border-border px-3 py-2 text-xs font-medium hover:bg-muted"
          >
            Today
          </button>
        </div>
      </div>

      {loading ? (
        <p className="p-6 text-center text-sm text-muted-foreground">Loading team schedule…</p>
      ) : error ? (
        <p className="p-6 text-center text-sm text-red-600">{error}</p>
      ) : (
        <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-7">
          {weekDays.map((day) => {
            const dayShifts = shifts.filter((shift) =>
              isSameCalendarDay(new Date(shift.startTime), day)
            );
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
                    <p className="text-xs text-muted-foreground">No shifts</p>
                  ) : (
                    dayShifts.map((shift) => {
                      const isMine = shift.employee.id === myEmployeeId;
                      const canSwap =
                        !isMine && new Date(shift.startTime).getTime() >= Date.now();

                      return (
                        <div
                          key={shift.id}
                          className={cn(
                            "rounded-md p-2 text-xs",
                            isMine ? "bg-orange/10 ring-1 ring-orange/30" : "bg-canvas"
                          )}
                        >
                          <p className="font-semibold text-navy">
                            {formatFullName(shift.employee.firstName, shift.employee.lastName)}
                          </p>
                          <p className="font-medium text-navy">
                            {formatAppTime(shift.startTime)} – {formatAppTime(shift.endTime)}
                          </p>
                          {shift.location ? (
                            <p className="mt-1 text-muted-foreground">{shift.location}</p>
                          ) : null}
                          {isMine ? (
                            <p className="mt-1 text-[10px] font-medium uppercase text-orange">
                              Your shift
                            </p>
                          ) : canSwap ? (
                            <button
                              type="button"
                              onClick={() => {
                                setSwapTargetId(shift.id);
                                setSwapMyShiftId("");
                                setSwapMessage("");
                              }}
                              className="mt-2 inline-flex items-center gap-1 rounded-md bg-white px-2 py-1 text-[11px] font-semibold text-navy ring-1 ring-border hover:bg-muted"
                            >
                              <Repeat className="h-3 w-3" />
                              Request swap
                            </button>
                          ) : null}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {swapTarget ? (
        <div className="border-t border-border bg-canvas/50 p-4">
          <p className="text-sm font-semibold text-navy">
            Swap with{" "}
            {formatFullName(swapTarget.employee.firstName, swapTarget.employee.lastName)}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            Their shift: {formatAppTime(swapTarget.startTime)} – {formatAppTime(swapTarget.endTime)}
            {swapTarget.location ? ` · ${swapTarget.location}` : ""}
          </p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
            <select
              value={swapMyShiftId}
              onChange={(e) => setSwapMyShiftId(e.target.value)}
              className="flex-1 rounded-lg border border-input px-3 py-2 text-sm"
            >
              <option value="">Select your shift to offer…</option>
              {myUpcomingShifts.map((shift) => (
                <option key={shift.id} value={shift.id}>
                  {formatAppTime(shift.startTime)} – {formatAppTime(shift.endTime)}
                  {shift.location ? ` · ${shift.location}` : ""}
                </option>
              ))}
            </select>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={swapBusy || !swapMyShiftId}
                onClick={() => void submitSwap()}
                className="rounded-lg bg-orange px-4 py-2 text-sm font-semibold text-orange-foreground disabled:opacity-60"
              >
                {swapBusy ? "Submitting…" : "Submit swap"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSwapTargetId(null);
                  setSwapMyShiftId("");
                }}
                className="rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-muted"
              >
                Cancel
              </button>
            </div>
          </div>
          {myUpcomingShifts.length === 0 ? (
            <p className="mt-2 text-xs text-muted-foreground">
              You need an upcoming assigned shift this week to request a swap.
            </p>
          ) : null}
        </div>
      ) : null}

      {swapMessage ? (
        <p className="border-t border-border px-4 py-3 text-sm text-navy">{swapMessage}</p>
      ) : null}
    </div>
  );
}
