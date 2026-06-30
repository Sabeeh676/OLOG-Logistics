"use client";

import { CalendarOff, Plus, RefreshCw } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { apiClient } from "@/lib/api/client";
import { formatFullName } from "@/lib/employees/types";
import { formatAppDateRange } from "@/lib/format/date";
import type { LeaveBalanceRecord } from "@/lib/leave/balances";
import {
  formatLeaveHours,
  LEAVE_STATUS_LABELS,
  LEAVE_STATUS_STYLES,
  LEAVE_TYPE_LABELS,
  type LeaveRequestRecord,
} from "@/lib/leave/types";
import { cn } from "@/lib/utils";

type LeaveTypeOption = LeaveRequestRecord["leaveType"];

const LEAVE_TYPE_OPTIONS: LeaveTypeOption[] = [
  "VACATION",
  "SICK",
  "PTO",
  "PERSONAL",
  "UNPAID",
];

type LeaveModuleProps = {
  initialRequests: LeaveRequestRecord[];
  initialBalances: LeaveBalanceRecord[];
  employeeName: string;
};

export function LeaveModule({
  initialRequests,
  initialBalances,
  employeeName,
}: LeaveModuleProps) {
  const [requests, setRequests] = useState(initialRequests);
  const [balances, setBalances] = useState(initialBalances);
  const [showForm, setShowForm] = useState(false);
  const [leaveType, setLeaveType] = useState<LeaveTypeOption>("VACATION");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const estimatedHours = useMemo(() => {
    if (!startDate || !endDate) return null;
    const start = new Date(`${startDate}T12:00:00`);
    const end = new Date(`${endDate}T12:00:00`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
      return null;
    }
    const days =
      Math.floor((end.getTime() - start.getTime()) / (24 * 60 * 60 * 1000)) + 1;
    return days * 8;
  }, [endDate, startDate]);

  const selectedBalance = useMemo(
    () => balances.find((balance) => balance.leaveType === leaveType) ?? null,
    [balances, leaveType]
  );

  const insufficientForRequest = useMemo(() => {
    if (!estimatedHours || !selectedBalance || leaveType === "UNPAID") {
      return false;
    }
    return estimatedHours > selectedBalance.available;
  }, [estimatedHours, leaveType, selectedBalance]);

  const loadRequests = useCallback(async () => {
    setRefreshing(true);
    setError("");
    try {
      const data = await apiClient<{ requests: LeaveRequestRecord[] }>(
        "/api/v1/leave/requests/me"
      );
      setRequests(data.requests);
      const balanceData = await apiClient<{ balances: LeaveBalanceRecord[] }>(
        "/api/v1/leave/balances/me"
      );
      setBalances(balanceData.balances);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load leave requests.");
    } finally {
      setRefreshing(false);
    }
  }, []);

  const submitRequest = useCallback(async () => {
    if (!startDate || !endDate) {
      setError("Start and end dates are required.");
      return;
    }

    setSubmitting(true);
    setError("");
    setMessage("");
    try {
      const data = await apiClient<{
        request: LeaveRequestRecord;
        message: string;
        balanceWarning?: boolean;
      }>(
        "/api/v1/leave/requests/me",
        {
          method: "POST",
          body: JSON.stringify({
            leaveType,
            startDate,
            endDate,
            reason: reason.trim() || undefined,
          }),
        }
      );
      setRequests((current) => [data.request, ...current]);
      setMessage(data.message);
      setShowForm(false);
      setStartDate("");
      setEndDate("");
      setReason("");
      setLeaveType("VACATION");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit leave request.");
    } finally {
      setSubmitting(false);
    }
  }, [endDate, leaveType, reason, startDate]);

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <CalendarOff className="h-6 w-6 text-orange" />
            <h2 className="text-2xl font-bold tracking-tight text-navy">Leave Requests</h2>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Request time off and track approval status for {employeeName}.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void loadRequests()}
            disabled={refreshing}
            className="inline-flex items-center gap-2 rounded-lg border border-border bg-white px-3 py-2 text-sm font-medium text-navy hover:bg-muted/50 disabled:opacity-60"
          >
            <RefreshCw className={cn("h-4 w-4", refreshing && "animate-spin")} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => {
              setShowForm((value) => !value);
              setError("");
              setMessage("");
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-orange px-3 py-2 text-sm font-semibold text-white hover:bg-orange/90"
          >
            <Plus className="h-4 w-4" />
            New request
          </button>
        </div>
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

      {balances.length > 0 ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {balances.map((balance) => (
            <div
              key={balance.id}
              className="rounded-xl border border-border bg-white px-4 py-3 shadow-sm"
            >
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {LEAVE_TYPE_LABELS[balance.leaveType]}
              </p>
              <p className="mt-1 text-2xl font-bold text-navy">
                {formatLeaveHours(balance.available)}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {formatLeaveHours(balance.used)} used of {formatLeaveHours(balance.allocated)}
              </p>
            </div>
          ))}
        </div>
      ) : null}

      {showForm ? (
        <div className="rounded-xl border border-border bg-white p-6 shadow-sm">
          <h3 className="text-lg font-semibold text-navy">Submit leave request</h3>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="font-medium text-navy">Leave type</span>
              <select
                value={leaveType}
                onChange={(event) => setLeaveType(event.target.value as LeaveTypeOption)}
                className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm"
              >
                {LEAVE_TYPE_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {LEAVE_TYPE_LABELS[option]}
                  </option>
                ))}
              </select>
            </label>
            <div className="hidden sm:block" />
            <label className="block text-sm">
              <span className="font-medium text-navy">Start date</span>
              <input
                type="date"
                value={startDate}
                onChange={(event) => setStartDate(event.target.value)}
                className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-navy">End date</span>
              <input
                type="date"
                value={endDate}
                onChange={(event) => setEndDate(event.target.value)}
                className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm sm:col-span-2">
              <span className="font-medium text-navy">Reason (optional)</span>
              <textarea
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                rows={3}
                placeholder="Brief reason for your supervisor"
                className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm"
              />
            </label>
          </div>
          {estimatedHours !== null ? (
            <p className="mt-3 text-sm text-muted-foreground">
              Estimated time off: {formatLeaveHours(estimatedHours)} (
              {formatAppDateRange(
                new Date(`${startDate}T12:00:00`),
                new Date(`${endDate}T12:00:00`)
              )}
              )
            </p>
          ) : null}
          {insufficientForRequest ? (
            <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
              This request exceeds your available {LEAVE_TYPE_LABELS[leaveType]} balance (
              {formatLeaveHours(selectedBalance?.available ?? 0)} available). It will be
              flagged for supervisor review.
            </p>
          ) : null}
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={() => void submitRequest()}
              disabled={submitting}
              className="rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white hover:bg-navy/90 disabled:opacity-60"
            >
              {submitting ? "Submitting…" : "Submit for approval"}
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-navy hover:bg-muted/50"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : null}

      <div className="rounded-xl border border-border bg-white shadow-sm">
        <div className="border-b border-border px-4 py-3">
          <h3 className="font-semibold text-navy">Your requests</h3>
        </div>
        {requests.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">
            No leave requests yet. Submit your first request above.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {requests.map((request) => (
              <li key={request.id} className="px-4 py-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-medium text-navy">
                      {LEAVE_TYPE_LABELS[request.leaveType]}
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {formatAppDateRange(
                        new Date(`${request.startDate}T12:00:00`),
                        new Date(`${request.endDate}T12:00:00`)
                      )}{" "}
                      · {formatLeaveHours(request.totalHours)}
                    </p>
                    {request.reason ? (
                      <p className="mt-2 text-sm text-navy/80">{request.reason}</p>
                    ) : null}
                    {request.insufficientBalance ? (
                      <p className="mt-2 text-sm font-medium text-amber-800">
                        Flagged: insufficient leave balance at submission
                      </p>
                    ) : null}
                    {request.status === "REJECTED" && request.rejectionNote ? (
                      <p className="mt-2 text-sm text-red-700">
                        Rejection note: {request.rejectionNote}
                      </p>
                    ) : null}
                  </div>
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-1 text-xs font-semibold",
                      LEAVE_STATUS_STYLES[request.status]
                    )}
                  >
                    {LEAVE_STATUS_LABELS[request.status]}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
