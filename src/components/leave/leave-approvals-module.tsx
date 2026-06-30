"use client";

import { CalendarCheck, Check, ChevronRight, X } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { apiClient } from "@/lib/api/client";
import { formatFullName } from "@/lib/employees/types";
import { formatAppDate, formatAppDateRange, formatAppTime } from "@/lib/format/date";
import {
  formatLeaveHours,
  LEAVE_STATUS_LABELS,
  LEAVE_STATUS_STYLES,
  LEAVE_TYPE_LABELS,
  type LeaveRequestRecord,
} from "@/lib/leave/types";
import type { ShiftRecord } from "@/lib/shifts/types";
import { cn } from "@/lib/utils";

type LeaveApprovalsModuleProps = {
  initialRequests: LeaveRequestRecord[];
};

type StatusFilter = "PENDING" | "APPROVED" | "REJECTED" | "ALL";

function shiftQueryRange(startDate: string, endDate: string) {
  const start = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${endDate}T23:59:59`);
  end.setDate(end.getDate() + 1);
  return {
    weekStart: start.toISOString(),
    weekEnd: end.toISOString(),
  };
}

function datesInRange(startDate: string, endDate: string): string[] {
  const dates: string[] = [];
  const cursor = new Date(`${startDate}T12:00:00`);
  const end = new Date(`${endDate}T12:00:00`);
  while (cursor <= end) {
    const y = cursor.getFullYear();
    const m = String(cursor.getMonth() + 1).padStart(2, "0");
    const d = String(cursor.getDate()).padStart(2, "0");
    dates.push(`${y}-${m}-${d}`);
    cursor.setDate(cursor.getDate() + 1);
  }
  return dates;
}

export function LeaveApprovalsModule({
  initialRequests,
}: LeaveApprovalsModuleProps) {
  const [requests, setRequests] = useState(initialRequests);
  const [filter, setFilter] = useState<StatusFilter>("PENDING");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [employeeShifts, setEmployeeShifts] = useState<ShiftRecord[]>([]);
  const [loadingContext, setLoadingContext] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [rejectionNote, setRejectionNote] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const selected = useMemo(
    () => requests.find((request) => request.id === selectedId) ?? null,
    [requests, selectedId]
  );

  const filteredRequests = useMemo(() => {
    if (filter === "ALL") return requests;
    return requests.filter((request) => request.status === filter);
  }, [filter, requests]);

  const loadRequests = useCallback(async (status?: StatusFilter) => {
    const query =
      status && status !== "ALL" ? `?status=${status}` : "";
    const data = await apiClient<{ requests: LeaveRequestRecord[] }>(
      `/api/v1/leave/requests${query}`
    );
    setRequests(data.requests);
  }, []);

  const openRequest = useCallback(async (request: LeaveRequestRecord) => {
    setSelectedId(request.id);
    setRejectionNote("");
    setError("");
    setMessage("");
    setLoadingContext(true);
    setEmployeeShifts([]);
    try {
      const range = shiftQueryRange(request.startDate, request.endDate);
      const shifts = await apiClient<ShiftRecord[]>(
        `/api/v1/shifts?weekStart=${encodeURIComponent(range.weekStart)}&weekEnd=${encodeURIComponent(range.weekEnd)}`
      );
      setEmployeeShifts(
        shifts.filter((shift) => shift.assignedEmployeeId === request.employeeId)
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load schedule context.");
    } finally {
      setLoadingContext(false);
    }
  }, []);

  const reviewRequest = useCallback(
    async (status: "APPROVED" | "REJECTED") => {
      if (!selected) return;

      if (status === "REJECTED" && !rejectionNote.trim()) {
        setError("Please enter a rejection note.");
        return;
      }

      setReviewing(true);
      setError("");
      setMessage("");
      try {
        const data = await apiClient<{ request: LeaveRequestRecord; message: string }>(
          `/api/v1/leave/requests/${selected.id}`,
          {
            method: "PATCH",
            body: JSON.stringify({
              status,
              rejectionNote: status === "REJECTED" ? rejectionNote.trim() : undefined,
            }),
          }
        );
        setRequests((current) =>
          current.map((item) => (item.id === data.request.id ? data.request : item))
        );
        setSelectedId(null);
        setEmployeeShifts([]);
        setMessage(data.message);
        await loadRequests(filter);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to review leave request.");
      } finally {
        setReviewing(false);
      }
    },
    [filter, loadRequests, rejectionNote, selected]
  );

  const handleFilterChange = useCallback(
    async (nextFilter: StatusFilter) => {
      setFilter(nextFilter);
      setSelectedId(null);
      setEmployeeShifts([]);
      setError("");
      setMessage("");
      try {
        await loadRequests(nextFilter);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load leave requests.");
      }
    },
    [loadRequests]
  );

  const calendarDays = selected
    ? datesInRange(selected.startDate, selected.endDate)
    : [];

  const shiftsByDay = useMemo(() => {
    const map = new Map<string, ShiftRecord[]>();
    for (const shift of employeeShifts) {
      const dayKey = shift.startTime.slice(0, 10);
      const list = map.get(dayKey) ?? [];
      list.push(shift);
      map.set(dayKey, list);
    }
    return map;
  }, [employeeShifts]);

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <CalendarCheck className="h-6 w-6 text-orange" />
          <h2 className="text-2xl font-bold tracking-tight text-navy">Leave Approvals</h2>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          Review pending time-off requests and check them against scheduled shifts.
        </p>
      </div>

      {message ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {message}
        </div>
      ) : null}

      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {(["PENDING", "APPROVED", "REJECTED", "ALL"] as StatusFilter[]).map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => void handleFilterChange(value)}
            className={cn(
              "rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              filter === value ? "bg-navy text-white" : "bg-muted/60 text-navy hover:bg-muted"
            )}
          >
            {value === "ALL" ? "All" : LEAVE_STATUS_LABELS[value]}
          </button>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="lg:col-span-2">
          <div className="rounded-xl border border-border bg-white shadow-sm">
            <div className="border-b border-border px-4 py-3">
              <h3 className="font-semibold text-navy">Requests</h3>
            </div>
            {filteredRequests.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted-foreground">
                No {filter === "ALL" ? "" : filter.toLowerCase()} leave requests.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {filteredRequests.map((request) => (
                  <li key={request.id}>
                    <button
                      type="button"
                      onClick={() => void openRequest(request)}
                      className={cn(
                        "flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/40",
                        selectedId === request.id && "bg-orange/5"
                      )}
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-navy">
                          {formatFullName(
                            request.employee.firstName,
                            request.employee.lastName
                          )}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {LEAVE_TYPE_LABELS[request.leaveType]} ·{" "}
                          {formatAppDateRange(
                            new Date(`${request.startDate}T12:00:00`),
                            new Date(`${request.endDate}T12:00:00`)
                          )}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase",
                            LEAVE_STATUS_STYLES[request.status]
                          )}
                        >
                          {LEAVE_STATUS_LABELS[request.status]}
                        </span>
                        {request.insufficientBalance ? (
                          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                            Low balance
                          </span>
                        ) : null}
                        <ChevronRight className="h-4 w-4 text-muted-foreground" />
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="lg:col-span-3">
          {!selected ? (
            <div className="flex h-full min-h-[280px] items-center justify-center rounded-xl border border-dashed border-border bg-muted/20 p-8 text-center text-sm text-muted-foreground">
              Select a leave request to review details and scheduled shifts.
            </div>
          ) : (
            <div className="space-y-4 rounded-xl border border-border bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-semibold text-navy">
                    {formatFullName(
                      selected.employee.firstName,
                      selected.employee.lastName
                    )}
                  </h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {selected.employee.employeeCode} · {selected.employee.email}
                  </p>
                </div>
                <span
                  className={cn(
                    "rounded-full px-2.5 py-1 text-xs font-semibold",
                    LEAVE_STATUS_STYLES[selected.status]
                  )}
                >
                  {LEAVE_STATUS_LABELS[selected.status]}
                </span>
              </div>

              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-muted-foreground">Leave type</dt>
                  <dd className="font-medium text-navy">
                    {LEAVE_TYPE_LABELS[selected.leaveType]}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Total hours</dt>
                  <dd className="font-medium text-navy">
                    {formatLeaveHours(selected.totalHours)}
                  </dd>
                </div>
                {selected.insufficientBalance ? (
                  <div className="sm:col-span-2">
                    <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
                      This request exceeds the employee&apos;s available leave balance and
                      was flagged at submission.
                    </p>
                  </div>
                ) : null}
                <div className="sm:col-span-2">
                  <dt className="text-muted-foreground">Date range</dt>
                  <dd className="font-medium text-navy">
                    {formatAppDateRange(
                      new Date(`${selected.startDate}T12:00:00`),
                      new Date(`${selected.endDate}T12:00:00`)
                    )}
                  </dd>
                </div>
                {selected.reason ? (
                  <div className="sm:col-span-2">
                    <dt className="text-muted-foreground">Reason</dt>
                    <dd className="text-navy">{selected.reason}</dd>
                  </div>
                ) : null}
              </dl>

              <div>
                <h4 className="text-sm font-semibold text-navy">Calendar check</h4>
                <p className="mt-1 text-xs text-muted-foreground">
                  Leave days highlighted; scheduled shifts shown for conflict review.
                </p>
                {loadingContext ? (
                  <p className="mt-3 text-sm text-muted-foreground">Loading shifts…</p>
                ) : (
                  <ul className="mt-3 space-y-2">
                    {calendarDays.map((dayKey) => {
                      const dayShifts = shiftsByDay.get(dayKey) ?? [];
                      return (
                        <li
                          key={dayKey}
                          className={cn(
                            "rounded-lg border px-3 py-2 text-sm",
                            dayShifts.length > 0
                              ? "border-amber-200 bg-amber-50"
                              : "border-emerald-200 bg-emerald-50/60"
                          )}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-medium text-navy">
                              {formatAppDate(`${dayKey}T12:00:00`)}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {dayShifts.length > 0
                                ? `${dayShifts.length} scheduled shift(s)`
                                : "No shifts scheduled"}
                            </span>
                          </div>
                          {dayShifts.length > 0 ? (
                            <ul className="mt-2 space-y-1 text-xs text-amber-900">
                              {dayShifts.map((shift) => (
                                <li key={shift.id}>
                                  {formatAppTime(shift.startTime)} –{" "}
                                  {formatAppTime(shift.endTime)}
                                  {shift.location ? ` · ${shift.location}` : ""}
                                </li>
                              ))}
                            </ul>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {selected.status === "PENDING" ? (
                <div className="space-y-3 border-t border-border pt-4">
                  <label className="block text-sm">
                    <span className="font-medium text-navy">Rejection note</span>
                    <textarea
                      value={rejectionNote}
                      onChange={(event) => setRejectionNote(event.target.value)}
                      rows={2}
                      placeholder="Required if rejecting"
                      className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm"
                    />
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void reviewRequest("APPROVED")}
                      disabled={reviewing}
                      className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                    >
                      <Check className="h-4 w-4" />
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => void reviewRequest("REJECTED")}
                      disabled={reviewing}
                      className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                    >
                      <X className="h-4 w-4" />
                      Reject
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
