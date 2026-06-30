"use client";

import { RefreshCw } from "lucide-react";
import { useCallback, useState } from "react";
import { apiClient } from "@/lib/api/client";
import { formatAppDateRange, formatAppTime } from "@/lib/format/date";
import type { TimesheetRecord } from "@/lib/timesheets/types";
import {
  formatHours,
  TIMESHEET_STATUS_LABELS,
  TIMESHEET_STATUS_STYLES,
} from "@/lib/timesheets/types";
import { cn } from "@/lib/utils";

type TimecardPayPeriodProps = {
  timesheet: TimesheetRecord;
  onTimesheetChange: (timesheet: TimesheetRecord) => void;
  onRefresh: () => Promise<void>;
};

function formatDayLabel(dateKey: string): string {
  const date = new Date(`${dateKey}T12:00:00`);
  return date.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

export function TimecardPayPeriod({
  timesheet,
  onTimesheetChange,
  onRefresh,
}: TimecardPayPeriodProps) {
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const refreshTimesheet = useCallback(async () => {
    setLoading(true);
    setError("");
    setMessage("");
    try {
      await onRefresh();
      setMessage("Timesheet updated from your latest punches.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to refresh timesheet.");
    } finally {
      setLoading(false);
    }
  }, [onRefresh]);

  const submitForReview = useCallback(async () => {
    setSubmitting(true);
    setError("");
    setMessage("");
    try {
      const data = await apiClient<{ timesheet: TimesheetRecord; message: string }>(
        `/api/v1/timesheets/${timesheet.id}?action=submit`,
        { method: "POST" }
      );
      onTimesheetChange(data.timesheet);
      setMessage(data.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit timesheet.");
    } finally {
      setSubmitting(false);
    }
  }, [onTimesheetChange, timesheet.id]);

  const canSubmit =
    (timesheet.status === "DRAFT" || timesheet.status === "REJECTED") &&
    timesheet.totalHours > 0;

  const workedEntries = timesheet.entries.filter((entry) => entry.totalHours > 0);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-border bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-navy">This pay period</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              {formatAppDateRange(
                new Date(timesheet.periodStart),
                new Date(timesheet.periodEnd)
              )}
            </p>
            <span
              className={cn(
                "mt-2 inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold",
                TIMESHEET_STATUS_STYLES[timesheet.status]
              )}
            >
              {TIMESHEET_STATUS_LABELS[timesheet.status]}
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void refreshTimesheet()}
              disabled={loading || timesheet.status === "APPROVED" || timesheet.status === "EXPORTED"}
              className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-medium text-navy transition-colors hover:bg-canvas disabled:opacity-50"
            >
              <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
              Update
            </button>
            {canSubmit && (
              <button
                type="button"
                onClick={() => void submitForReview()}
                disabled={submitting}
                className="rounded-lg bg-orange px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-orange-hover disabled:opacity-50"
              >
                {submitting ? "Submitting…" : "Submit timesheet"}
              </button>
            )}
          </div>
        </div>

        {timesheet.rejectionNote && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <span className="font-semibold">Rejection note:</span>{" "}
            {timesheet.rejectionNote}
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {message && (
          <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            {message}
          </div>
        )}

        {timesheet.status === "SUBMITTED" && (
          <p className="mt-4 text-sm text-muted-foreground">
            Awaiting supervisor approval.
          </p>
        )}

        {timesheet.status === "APPROVED" && (
          <p className="mt-4 text-sm text-emerald-700">
            Approved
            {timesheet.approvedAt
              ? ` on ${formatAppTime(timesheet.approvedAt)}`
              : ""}
            . Locked for payroll.
          </p>
        )}
      </div>

      <div className="rounded-2xl border border-border bg-white shadow-sm">
        <div className="border-b border-border px-5 py-4">
          <h3 className="text-sm font-semibold text-navy">Weekly hours</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Auto-generated from your clock punches. Overtime applies after 40 regular hours.
          </p>
        </div>

        {workedEntries.length === 0 ? (
          <div className="px-5 py-10 text-center text-sm text-muted-foreground">
            No hours recorded this week. Clock in to start tracking.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-canvas/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="px-5 py-3 font-medium">Day</th>
                  <th className="px-5 py-3 font-medium">Regular</th>
                  <th className="px-5 py-3 font-medium">OT</th>
                  <th className="px-5 py-3 font-medium">Holiday</th>
                  <th className="px-5 py-3 font-medium">Total</th>
                </tr>
              </thead>
              <tbody>
                {workedEntries.map((entry) => (
                  <tr key={entry.id} className="border-b border-border last:border-0">
                    <td className="px-5 py-3 font-medium text-navy">
                      {formatDayLabel(entry.date)}
                    </td>
                    <td className="px-5 py-3">{formatHours(entry.regularHours)}</td>
                    <td className="px-5 py-3">{formatHours(entry.overtimeHours)}</td>
                    <td className="px-5 py-3">{formatHours(entry.holidayHours)}</td>
                    <td className="px-5 py-3 font-semibold">{formatHours(entry.totalHours)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
