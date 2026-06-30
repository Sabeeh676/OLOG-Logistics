"use client";

import { Check, ChevronRight, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { apiClient } from "@/lib/api/client";
import { PUNCH_TYPE_LABELS } from "@/lib/attendance/types";
import { formatFullName } from "@/lib/employees/types";
import { formatAppDateRange, formatAppTime } from "@/lib/format/date";
import type { TimesheetDetailRecord, TimesheetRecord } from "@/lib/timesheets/types";
import {
  formatHours,
  TIMESHEET_STATUS_LABELS,
  TIMESHEET_STATUS_STYLES,
} from "@/lib/timesheets/types";
import { cn } from "@/lib/utils";

type TimesheetsAdminModuleProps = {
  initialTimesheets: TimesheetRecord[];
};

type StatusFilter = "SUBMITTED" | "APPROVED" | "EXPORTED" | "REJECTED" | "ALL";

function formatDayLabel(dateKey: string): string {
  const date = new Date(`${dateKey}T12:00:00`);
  return date.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

export function TimesheetsAdminModule({
  initialTimesheets,
}: TimesheetsAdminModuleProps) {
  const [timesheets, setTimesheets] = useState(initialTimesheets);
  const [filter, setFilter] = useState<StatusFilter>("SUBMITTED");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<TimesheetDetailRecord | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [bulkApproving, setBulkApproving] = useState(false);
  const [rejectionNote, setRejectionNote] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const filteredTimesheets = useMemo(() => {
    if (filter === "ALL") return timesheets;
    return timesheets.filter((sheet) => sheet.status === filter);
  }, [filter, timesheets]);

  const loadTimesheets = useCallback(async (status?: StatusFilter) => {
    const query =
      status && status !== "ALL" ? `?status=${status}` : "";
    const data = await apiClient<{ timesheets: TimesheetRecord[] }>(
      `/api/v1/timesheets${query}`
    );
    setTimesheets(data.timesheets);
  }, []);

  const openDetail = useCallback(async (timesheetId: string) => {
    setSelectedId(timesheetId);
    setLoadingDetail(true);
    setError("");
    setMessage("");
    setRejectionNote("");
    try {
      const data = await apiClient<{ timesheet: TimesheetDetailRecord }>(
        `/api/v1/timesheets/${timesheetId}`
      );
      setDetail(data.timesheet);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load timesheet.");
      setDetail(null);
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  const reviewTimesheet = useCallback(
    async (status: "APPROVED" | "REJECTED") => {
      if (!detail) return;

      if (status === "REJECTED" && !rejectionNote.trim()) {
        setError("Please enter a rejection note.");
        return;
      }

      setReviewing(true);
      setError("");
      setMessage("");
      try {
        const data = await apiClient<{ timesheet: TimesheetRecord; message: string }>(
          `/api/v1/timesheets/${detail.id}`,
          {
            method: "PATCH",
            body: JSON.stringify({
              status,
              rejectionNote: status === "REJECTED" ? rejectionNote.trim() : undefined,
            }),
          }
        );
        setDetail(null);
        setSelectedId(null);
        setMessage(data.message);
        await loadTimesheets(filter);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to review timesheet.");
      } finally {
        setReviewing(false);
      }
    },
    [detail, filter, loadTimesheets, rejectionNote]
  );

  const handleFilterChange = useCallback(
    async (nextFilter: StatusFilter) => {
      setFilter(nextFilter);
      setSelectedId(null);
      setDetail(null);
      setError("");
      setMessage("");
      try {
        await loadTimesheets(nextFilter);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load timesheets.");
      }
    },
    [loadTimesheets]
  );

  const bulkApproveSubmitted = useCallback(async () => {
    const submittedCount = timesheets.filter((sheet) => sheet.status === "SUBMITTED").length;
    if (submittedCount === 0) return;

    if (
      !confirm(
        `Approve all ${submittedCount} submitted timesheet${submittedCount === 1 ? "" : "s"}?`
      )
    ) {
      return;
    }

    setBulkApproving(true);
    setError("");
    setMessage("");
    try {
      const data = await apiClient<{ message: string; approved: number }>(
        "/api/v1/timesheets/bulk-approve",
        {
          method: "POST",
          body: JSON.stringify({}),
        }
      );
      setMessage(data.message);
      setDetail(null);
      setSelectedId(null);
      await loadTimesheets(filter);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to bulk approve timesheets.");
    } finally {
      setBulkApproving(false);
    }
  }, [filter, loadTimesheets, timesheets]);

  const submittedCount = useMemo(
    () => timesheets.filter((sheet) => sheet.status === "SUBMITTED").length,
    [timesheets]
  );

  const workedEntries = detail?.entries.filter((entry) => entry.totalHours > 0) ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-navy">Timesheet Approvals</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Review submitted team timesheets and compare calculated hours against raw punches.
          </p>
        </div>
        <Link
          href="/dashboard/timesheets/corrections"
          className="rounded-lg border border-border px-3 py-2 text-sm font-medium text-navy hover:bg-muted/50"
        >
          Timecard corrections
        </Link>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
        {(["SUBMITTED", "APPROVED", "EXPORTED", "REJECTED", "ALL"] as StatusFilter[]).map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => void handleFilterChange(value)}
            className={cn(
              "rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              filter === value
                ? "bg-navy text-white"
                : "border border-border bg-white text-navy hover:bg-canvas"
            )}
          >
            {value === "ALL" ? "All" : TIMESHEET_STATUS_LABELS[value]}
          </button>
        ))}
        </div>
        {submittedCount > 0 && (
          <button
            type="button"
            onClick={() => void bulkApproveSubmitted()}
            disabled={bulkApproving}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            <Check className="h-4 w-4" />
            {bulkApproving ? "Approving…" : `Approve all (${submittedCount})`}
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {message && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {message}
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[22rem,minmax(0,1fr)]">
        <div className="rounded-xl border border-border bg-white shadow-sm">
          <div className="border-b border-border px-4 py-3">
            <h3 className="text-sm font-semibold text-navy">
              {filter === "ALL" ? "All timesheets" : TIMESHEET_STATUS_LABELS[filter]}
            </h3>
          </div>

          {filteredTimesheets.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm text-muted-foreground">
              No timesheets in this queue.
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {filteredTimesheets.map((sheet) => {
                const employeeName = formatFullName(
                  sheet.employee.firstName,
                  sheet.employee.lastName
                );
                const isSelected = selectedId === sheet.id;

                return (
                  <li key={sheet.id}>
                    <button
                      type="button"
                      onClick={() => void openDetail(sheet.id)}
                      className={cn(
                        "flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-canvas",
                        isSelected && "bg-orange/5"
                      )}
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-navy">{employeeName}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {formatAppDateRange(
                            new Date(sheet.periodStart),
                            new Date(sheet.periodEnd)
                          )}
                        </p>
                        <div className="mt-2 flex items-center gap-2">
                          <span
                            className={cn(
                              "inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold",
                              TIMESHEET_STATUS_STYLES[sheet.status]
                            )}
                          >
                            {TIMESHEET_STATUS_LABELS[sheet.status]}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {formatHours(sheet.totalHours)} total
                          </span>
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="rounded-xl border border-border bg-white shadow-sm">
          {!selectedId ? (
            <div className="flex min-h-[24rem] items-center justify-center px-6 py-10 text-center text-sm text-muted-foreground">
              Select a timesheet to review entries and punch details.
            </div>
          ) : loadingDetail ? (
            <div className="flex min-h-[24rem] items-center justify-center text-sm text-muted-foreground">
              Loading timesheet…
            </div>
          ) : detail ? (
            <div className="space-y-5 p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h3 className="text-lg font-semibold text-navy">
                    {formatFullName(detail.employee.firstName, detail.employee.lastName)}
                  </h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {formatAppDateRange(
                      new Date(detail.periodStart),
                      new Date(detail.periodEnd)
                    )}
                  </p>
                  <span
                    className={cn(
                      "mt-2 inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold",
                      TIMESHEET_STATUS_STYLES[detail.status]
                    )}
                  >
                    {TIMESHEET_STATUS_LABELS[detail.status]}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
                  <div className="rounded-lg bg-canvas px-3 py-2">
                    <p className="text-[11px] uppercase text-muted-foreground">Regular</p>
                    <p className="font-semibold text-navy">{formatHours(detail.regularHours)}</p>
                  </div>
                  <div className="rounded-lg bg-canvas px-3 py-2">
                    <p className="text-[11px] uppercase text-muted-foreground">OT</p>
                    <p className="font-semibold text-navy">{formatHours(detail.overtimeHours)}</p>
                  </div>
                  <div className="rounded-lg bg-canvas px-3 py-2">
                    <p className="text-[11px] uppercase text-muted-foreground">Holiday</p>
                    <p className="font-semibold text-navy">{formatHours(detail.holidayHours)}</p>
                  </div>
                  <div className="rounded-lg bg-orange/10 px-3 py-2">
                    <p className="text-[11px] uppercase text-orange">Total</p>
                    <p className="font-semibold text-navy">{formatHours(detail.totalHours)}</p>
                  </div>
                </div>
              </div>

              {detail.status === "SUBMITTED" && (
                <div className="flex flex-wrap items-end gap-3 rounded-lg border border-border bg-canvas/50 p-4">
                  <div className="min-w-[16rem] flex-1">
                    <label
                      htmlFor="rejection-note"
                      className="text-xs font-medium uppercase tracking-wide text-muted-foreground"
                    >
                      Rejection note (required to reject)
                    </label>
                    <input
                      id="rejection-note"
                      value={rejectionNote}
                      onChange={(event) => setRejectionNote(event.target.value)}
                      placeholder="Explain what needs to be corrected"
                      className="mt-1 w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void reviewTimesheet("APPROVED")}
                      disabled={reviewing}
                      className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <Check className="h-4 w-4" />
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => void reviewTimesheet("REJECTED")}
                      disabled={reviewing}
                      className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                    >
                      <X className="h-4 w-4" />
                      Reject
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-4">
                {workedEntries.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No worked hours on this timesheet.</p>
                ) : (
                  workedEntries.map((entry) => {
                    const punches = detail.punchesByDate[entry.date] ?? [];

                    return (
                      <div
                        key={entry.id}
                        className="rounded-lg border border-border bg-canvas/30 p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <p className="font-semibold text-navy">{formatDayLabel(entry.date)}</p>
                            <p className="mt-1 text-sm text-muted-foreground">
                              {formatHours(entry.regularHours)} regular ·{" "}
                              {formatHours(entry.overtimeHours)} OT
                              {entry.holidayHours > 0
                                ? ` · ${formatHours(entry.holidayHours)} holiday`
                                : ""}{" "}
                              · {formatHours(entry.totalHours)} total
                              {entry.breakMinutes > 0 ? ` · ${entry.breakMinutes}m breaks` : ""}
                            </p>
                          </div>
                          {entry.shift && (
                            <p className="text-xs text-muted-foreground">
                              Scheduled {formatAppTime(entry.shift.startTime)} –{" "}
                              {formatAppTime(entry.shift.endTime)}
                            </p>
                          )}
                        </div>

                        <div className="mt-3 grid gap-3 lg:grid-cols-2">
                          <div className="rounded-md border border-border bg-white p-3">
                            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                              Calculated entry
                            </p>
                            <dl className="mt-2 space-y-1 text-sm">
                              <div className="flex justify-between">
                                <dt>Regular</dt>
                                <dd>{formatHours(entry.regularHours)}</dd>
                              </div>
                              <div className="flex justify-between">
                                <dt>Overtime</dt>
                                <dd>{formatHours(entry.overtimeHours)}</dd>
                              </div>
                              <div className="flex justify-between">
                                <dt>Holiday</dt>
                                <dd>{formatHours(entry.holidayHours)}</dd>
                              </div>
                              <div className="flex justify-between font-semibold text-navy">
                                <dt>Total</dt>
                                <dd>{formatHours(entry.totalHours)}</dd>
                              </div>
                            </dl>
                          </div>

                          <div className="rounded-md border border-border bg-white p-3">
                            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                              Raw punches
                            </p>
                            {punches.length === 0 ? (
                              <p className="mt-2 text-sm text-muted-foreground">No punches recorded.</p>
                            ) : (
                              <ul className="mt-2 space-y-1.5 text-sm">
                                {punches.map((punch) => (
                                  <li
                                    key={punch.id}
                                    className="flex items-center justify-between gap-3"
                                  >
                                    <span className="font-medium text-navy">
                                      {PUNCH_TYPE_LABELS[punch.type]}
                                    </span>
                                    <span className="text-muted-foreground">
                                      {formatAppTime(punch.punchedAt)}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          ) : (
            <div className="flex min-h-[24rem] items-center justify-center px-6 py-10 text-center text-sm text-muted-foreground">
              Unable to load this timesheet.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
