"use client";

import { Calendar, ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { apiClient, ApiClientError } from "@/lib/api/client";
import { formatAppMonthDay, formatAppWeekday, formatAppDateRange } from "@/lib/format/date";
import { useHydrated } from "@/hooks/use-hydrated";
import {
  formatRosterCellLabel,
  isTrainingBlockType,
  ROSTER_BLOCK_BY_TYPE,
  toRosterWeekStartKey,
  type EmployeeRosterWeekRecord,
  type RosterBlockType,
} from "@/lib/roster/types";
import { getWeekDays, getWeekStart, isSameCalendarDay } from "@/lib/shifts/types";
import { cn } from "@/lib/utils";
import { AmazonRosterOverlayPanel } from "@/components/my-schedule/amazon-roster-overlay-panel";

type MyRosterPanelProps = {
  initialWeekAnchor: string;
  initialRoster?: EmployeeRosterWeekRecord | null;
};

export function MyRosterPanel({
  initialWeekAnchor,
  initialRoster = null,
}: MyRosterPanelProps) {
  const hydrated = useHydrated();
  const [weekAnchor, setWeekAnchor] = useState(() => new Date(initialWeekAnchor));
  const [roster, setRoster] = useState<EmployeeRosterWeekRecord | null>(initialRoster);
  const [loading, setLoading] = useState(!initialRoster);
  const [error, setError] = useState("");

  const weekDays = useMemo(() => getWeekDays(weekAnchor), [weekAnchor]);
  const weekStart = useMemo(() => getWeekStart(weekAnchor), [weekAnchor]);
  const weekStartKey = useMemo(() => toRosterWeekStartKey(weekStart), [weekStart]);

  const assignmentByDay = useMemo(() => {
    const map = new Map<number, EmployeeRosterWeekRecord["assignments"][number]>();
    for (const assignment of roster?.assignments ?? []) {
      map.set(assignment.dayOfWeek, assignment);
    }
    return map;
  }, [roster]);

  const loadRoster = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await apiClient<EmployeeRosterWeekRecord>(
        `/api/v1/roster/me?weekStart=${encodeURIComponent(weekStartKey)}`
      );
      setRoster(data);
    } catch (err) {
      setRoster(null);
      if (err instanceof ApiClientError && err.status === 404) {
        setError("No published roster for this week yet.");
      } else {
        setError(err instanceof Error ? err.message : "Failed to load roster.");
      }
    } finally {
      setLoading(false);
    }
  }, [weekStartKey]);

  useEffect(() => {
    void loadRoster();
  }, [loadRoster]);

  const weekLabel = formatAppDateRange(weekStart, weekDays[6]!);

  return (
    <div id="my-roster" className="rounded-xl border border-border bg-white shadow-sm">
      <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <Calendar className="h-5 w-5 text-teal-600" />
          <div>
            <h3 className="text-lg font-semibold text-navy">My Roster</h3>
            <p className="text-xs text-muted-foreground">
              Your Parcel / Backup / Training assignments for the week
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
            onClick={() => setWeekAnchor(new Date())}
            className="rounded-lg border border-border px-3 py-2 text-xs font-medium hover:bg-muted"
          >
            Today
          </button>
        </div>
      </div>

      {loading ? (
        <p className="p-6 text-center text-sm text-muted-foreground">Loading roster…</p>
      ) : error ? (
        <p className="p-6 text-center text-sm text-muted-foreground">{error}</p>
      ) : (
        <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-7">
          {weekDays.map((day, dayIndex) => {
            const assignment = assignmentByDay.get(dayIndex);
            const blockConfig = assignment
              ? ROSTER_BLOCK_BY_TYPE[assignment.blockType as RosterBlockType]
              : null;
            const isToday = hydrated && isSameCalendarDay(day, new Date());

            return (
              <div
                key={day.toISOString()}
                className={cn(
                  "rounded-lg border border-border p-3",
                  isToday && "border-teal-400/50 bg-teal-50/40"
                )}
              >
                <p className="text-xs font-semibold uppercase text-muted-foreground">
                  {formatAppWeekday(day)}
                </p>
                <p
                  className={cn(
                    "text-sm font-semibold",
                    isToday ? "text-teal-700" : "text-navy"
                  )}
                >
                  {formatAppMonthDay(day)}
                </p>
                <div className="mt-2">
                  {blockConfig ? (
                    <div
                      className={cn(
                        "rounded-md px-2 py-1.5 text-xs font-semibold",
                        blockConfig.bgClass,
                        blockConfig.textClass
                      )}
                    >
                      {formatRosterCellLabel(assignment!.blockType, assignment!.note)}
                      {isTrainingBlockType(assignment!.blockType) && assignment!.note ? (
                        <p className="mt-0.5 truncate font-normal opacity-90">
                          {assignment!.note}
                        </p>
                      ) : null}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">—</p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="border-t border-border p-4">
        <AmazonRosterOverlayPanel weekAnchor={weekAnchor.toISOString()} />
      </div>
    </div>
  );
}
