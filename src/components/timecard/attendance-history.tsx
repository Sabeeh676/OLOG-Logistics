"use client";

import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { apiClient } from "@/lib/api/client";
import type { MonthlyAttendanceSummary } from "@/lib/attendance/summary";
import { PUNCTUALITY_LABELS } from "@/lib/attendance/punctuality";
import type { PunctualityStatus } from "@/lib/attendance/punctuality";
import { formatAppTime } from "@/lib/format/date";
import { cn } from "@/lib/utils";

type AttendanceHistoryProps = {
  summary: MonthlyAttendanceSummary;
  showTodaySummary?: boolean;
  defaultHistoryExpanded?: boolean;
  onSummaryChange?: (summary: MonthlyAttendanceSummary) => void;
};

function shiftMonth(month: string, delta: number): string {
  const [year, monthNum] = month.split("-").map(Number);
  const date = new Date(year, monthNum - 1 + delta, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function formatMonthLabel(month: string): string {
  const [year, monthNum] = month.split("-").map(Number);
  return new Date(year, monthNum - 1, 1).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
}

function formatDayLabel(dateKey: string): string {
  const date = new Date(`${dateKey}T12:00:00`);
  return date.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

function punctualityStyles(status: PunctualityStatus): string {
  switch (status) {
    case "ON_TIME":
      return "bg-emerald-50 text-emerald-800";
    case "LATE":
      return "bg-red-50 text-red-700";
    case "ABSENT":
      return "bg-slate-100 text-slate-600";
    case "INCOMPLETE":
      return "bg-amber-50 text-amber-900";
    case "NO_SHIFT":
      return "bg-blue-50 text-blue-800";
    default:
      return "bg-slate-50 text-slate-500";
  }
}

export function AttendanceHistory({
  summary,
  showTodaySummary = true,
  defaultHistoryExpanded = true,
  onSummaryChange,
}: AttendanceHistoryProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [historyExpanded, setHistoryExpanded] = useState(defaultHistoryExpanded);

  const todayKey = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  }, []);

  const todayRecord = useMemo(
    () => summary.days.find((day) => day.date === todayKey) ?? null,
    [summary.days, todayKey]
  );

  const loadMonth = useCallback(async (month: string) => {
    setLoading(true);
    setError("");
    try {
      const data = await apiClient<MonthlyAttendanceSummary>(
        `/api/v1/attendance/summary?month=${month}`
      );
      onSummaryChange?.(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load attendance.");
    } finally {
      setLoading(false);
    }
  }, [onSummaryChange]);

  return (
    <div className="space-y-6">
      {showTodaySummary && todayRecord && (
        <div className="rounded-2xl border border-border bg-white p-6 shadow-sm">
          <h3 className="text-sm font-semibold text-navy">Today</h3>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl bg-canvas px-4 py-3">
              <p className="text-xs text-muted-foreground">Hours worked</p>
              <p className="mt-1 text-2xl font-bold text-navy">
                {todayRecord.hoursWorkedLabel}
              </p>
            </div>
            <div className="rounded-xl bg-canvas px-4 py-3">
              <p className="text-xs text-muted-foreground">Clock in / out</p>
              <p className="mt-1 text-sm font-semibold text-navy">
                {todayRecord.clockIn
                  ? formatAppTime(new Date(todayRecord.clockIn))
                  : "—"}{" "}
                /{" "}
                {todayRecord.clockOut
                  ? formatAppTime(new Date(todayRecord.clockOut))
                  : todayRecord.minutesWorked > 0
                    ? "Active"
                    : "—"}
              </p>
            </div>
            <div className="rounded-xl bg-canvas px-4 py-3">
              <p className="text-xs text-muted-foreground">Status</p>
              <p className="mt-2">
                <span
                  className={cn(
                    "inline-flex rounded-full px-2.5 py-1 text-xs font-semibold",
                    punctualityStyles(todayRecord.punctuality)
                  )}
                >
                  {PUNCTUALITY_LABELS[todayRecord.punctuality]}
                  {todayRecord.latenessMinutes
                    ? ` (+${todayRecord.latenessMinutes}m)`
                    : ""}
                </span>
              </p>
            </div>
          </div>
          {todayRecord.scheduledShift && (
            <p className="mt-4 text-xs text-muted-foreground">
              Scheduled:{" "}
              {formatAppTime(new Date(todayRecord.scheduledShift.startTime))} –{" "}
              {formatAppTime(new Date(todayRecord.scheduledShift.endTime))}
              {todayRecord.scheduledShift.location
                ? ` · ${todayRecord.scheduledShift.location}`
                : ""}
            </p>
          )}
        </div>
      )}

      <div className="rounded-2xl border border-border bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-navy">Attendance history</h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Punctuality and shift compliance for the month
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={() => void loadMonth(shiftMonth(summary.month, -1))}
              className="rounded-lg border border-border p-2 text-navy hover:bg-canvas disabled:opacity-50"
              aria-label="Previous month"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-[9rem] text-center text-sm font-medium text-navy">
              {formatMonthLabel(summary.month)}
            </span>
            <button
              type="button"
              disabled={loading}
              onClick={() => void loadMonth(shiftMonth(summary.month, 1))}
              className="rounded-lg border border-border p-2 text-navy hover:bg-canvas disabled:opacity-50"
              aria-label="Next month"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl bg-canvas px-3 py-2">
            <p className="text-xs text-muted-foreground">Total hours</p>
            <p className="text-lg font-bold text-navy">{summary.totals.totalHoursLabel}</p>
          </div>
          <div className="rounded-xl bg-emerald-50 px-3 py-2">
            <p className="text-xs text-emerald-800">On time</p>
            <p className="text-lg font-bold text-emerald-900">{summary.totals.onTimeDays}</p>
          </div>
          <div className="rounded-xl bg-red-50 px-3 py-2">
            <p className="text-xs text-red-800">Late</p>
            <p className="text-lg font-bold text-red-900">{summary.totals.lateDays}</p>
          </div>
          <div className="rounded-xl bg-slate-100 px-3 py-2">
            <p className="text-xs text-slate-600">Absent</p>
            <p className="text-lg font-bold text-slate-800">{summary.totals.absentDays}</p>
          </div>
        </div>

        {error && (
          <p className="mt-4 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        )}

        <button
          type="button"
          onClick={() => setHistoryExpanded((value) => !value)}
          className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-orange hover:underline"
        >
          {historyExpanded ? (
            <>
              <ChevronUp className="h-4 w-4" />
              Hide daily records
            </>
          ) : (
            <>
              <ChevronDown className="h-4 w-4" />
              View daily records
            </>
          )}
        </button>

        {historyExpanded && (
        <div className="mt-4 overflow-x-auto">
          {summary.days.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No attendance records for this month.
            </p>
          ) : (
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="px-3 py-2 font-semibold">Date</th>
                  <th className="px-3 py-2 font-semibold">Scheduled</th>
                  <th className="px-3 py-2 font-semibold">Clock in</th>
                  <th className="px-3 py-2 font-semibold">Clock out</th>
                  <th className="px-3 py-2 font-semibold">Hours</th>
                  <th className="px-3 py-2 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody>
                {summary.days.map((day) => (
                  <tr key={day.date} className="border-b border-border/70">
                    <td className="px-3 py-3 font-medium text-navy">
                      {formatDayLabel(day.date)}
                    </td>
                    <td className="px-3 py-3 text-muted-foreground">
                      {day.scheduledShift
                        ? formatAppTime(new Date(day.scheduledShift.startTime))
                        : "—"}
                    </td>
                    <td className="px-3 py-3 text-muted-foreground">
                      {day.clockIn ? formatAppTime(new Date(day.clockIn)) : "—"}
                    </td>
                    <td className="px-3 py-3 text-muted-foreground">
                      {day.clockOut
                        ? formatAppTime(new Date(day.clockOut))
                        : day.minutesWorked > 0
                          ? "Active"
                          : "—"}
                    </td>
                    <td className="px-3 py-3 font-medium text-navy">
                      {day.minutesWorked > 0 ? day.hoursWorkedLabel : "—"}
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={cn(
                          "inline-flex rounded-full px-2.5 py-1 text-xs font-semibold",
                          punctualityStyles(day.punctuality)
                        )}
                      >
                        {PUNCTUALITY_LABELS[day.punctuality]}
                        {day.latenessMinutes ? ` +${day.latenessMinutes}m` : ""}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        )}
      </div>
    </div>
  );
}
