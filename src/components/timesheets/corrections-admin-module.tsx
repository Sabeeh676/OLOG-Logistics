"use client";

import { Check, ClipboardList, RefreshCw, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { apiClient } from "@/lib/api/client";
import {
  CORRECTION_STATUS_LABELS,
  CORRECTION_STATUS_STYLES,
  CORRECTION_TYPE_LABELS,
  type TimecardCorrectionRecord,
} from "@/lib/attendance/correction-types";
import { formatFullName } from "@/lib/employees/types";
import { formatAppTime } from "@/lib/format/date";
import { cn } from "@/lib/utils";

type CorrectionsAdminModuleProps = {
  initialCorrections: TimecardCorrectionRecord[];
};

type StatusFilter = "PENDING" | "APPROVED" | "REJECTED" | "ALL";

export function CorrectionsAdminModule({
  initialCorrections,
}: CorrectionsAdminModuleProps) {
  const [corrections, setCorrections] = useState(initialCorrections);
  const [filter, setFilter] = useState<StatusFilter>("PENDING");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [rejectionNote, setRejectionNote] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const selected = useMemo(
    () => corrections.find((row) => row.id === selectedId) ?? null,
    [corrections, selectedId]
  );

  const filtered = useMemo(() => {
    if (filter === "ALL") return corrections;
    return corrections.filter((row) => row.status === filter);
  }, [corrections, filter]);

  const loadCorrections = useCallback(async (status?: StatusFilter) => {
    const query = status && status !== "ALL" ? `?status=${status}` : "";
    const data = await apiClient<{ corrections: TimecardCorrectionRecord[] }>(
      `/api/v1/attendance/corrections${query}`
    );
    setCorrections(data.corrections);
  }, []);

  const review = useCallback(
    async (status: "APPROVED" | "REJECTED") => {
      if (!selected) return;
      if (status === "REJECTED" && !rejectionNote.trim()) {
        setError("A rejection note is required.");
        return;
      }

      setReviewing(true);
      setError("");
      setMessage("");
      try {
        const data = await apiClient<{
          correction: TimecardCorrectionRecord;
          message: string;
        }>(`/api/v1/attendance/corrections/${selected.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            status,
            rejectionNote: rejectionNote.trim() || undefined,
          }),
        });
        setCorrections((current) =>
          current.map((row) => (row.id === data.correction.id ? data.correction : row))
        );
        setMessage(data.message);
        setSelectedId(null);
        setRejectionNote("");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to review correction.");
      } finally {
        setReviewing(false);
      }
    },
    [rejectionNote, selected]
  );

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <ClipboardList className="h-6 w-6 text-orange" />
            <h2 className="text-2xl font-bold tracking-tight text-navy">
              Timecard Corrections
            </h2>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Review missed or incorrect punch requests from your team.
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            href="/dashboard/timesheets"
            className="rounded-lg border border-border px-3 py-2 text-sm font-medium text-navy hover:bg-muted/50"
          >
            Timesheet approvals
          </Link>
          <button
            type="button"
            onClick={() => void loadCorrections(filter)}
            className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-medium text-navy hover:bg-muted/50"
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {(["PENDING", "APPROVED", "REJECTED", "ALL"] as StatusFilter[]).map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => {
              setFilter(value);
              void loadCorrections(value);
            }}
            className={cn(
              "rounded-full px-3 py-1 text-xs font-semibold",
              filter === value
                ? "bg-navy text-white"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            )}
          >
            {value === "ALL" ? "All" : CORRECTION_STATUS_LABELS[value]}
          </button>
        ))}
      </div>

      {error ? (
        <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          {message}
        </p>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr),minmax(0,22rem)]">
        <div className="overflow-hidden rounded-xl border border-border bg-white shadow-sm">
          <table className="min-w-full text-sm">
            <thead className="bg-canvas text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Employee</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Requested time</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-muted-foreground">
                    No correction requests in this view.
                  </td>
                </tr>
              ) : (
                filtered.map((row) => (
                  <tr
                    key={row.id}
                    onClick={() => {
                      setSelectedId(row.id);
                      setRejectionNote("");
                      setError("");
                      setMessage("");
                    }}
                    className={cn(
                      "cursor-pointer border-t border-border hover:bg-muted/30",
                      selectedId === row.id && "bg-orange/5"
                    )}
                  >
                    <td className="px-4 py-3 font-medium text-navy">
                      {formatFullName(row.employee.firstName, row.employee.lastName)}
                      <span className="ml-1 text-xs text-muted-foreground">
                        ({row.employee.employeeCode})
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {CORRECTION_TYPE_LABELS[row.requestedType as "CLOCK_IN" | "CLOCK_OUT"]}
                    </td>
                    <td className="px-4 py-3">{formatAppTime(row.requestedTime)}</td>
                    <td className="px-4 py-3">
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-xs font-semibold",
                          CORRECTION_STATUS_STYLES[row.status]
                        )}
                      >
                        {CORRECTION_STATUS_LABELS[row.status]}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="rounded-xl border border-border bg-white p-4 shadow-sm">
          {selected ? (
            <div className="space-y-4">
              <div>
                <h3 className="font-semibold text-navy">Review request</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  {formatFullName(selected.employee.firstName, selected.employee.lastName)}
                </p>
              </div>
              <dl className="space-y-2 text-sm">
                <div>
                  <dt className="text-muted-foreground">Punch type</dt>
                  <dd className="font-medium text-navy">
                    {CORRECTION_TYPE_LABELS[selected.requestedType as "CLOCK_IN" | "CLOCK_OUT"]}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Requested time</dt>
                  <dd className="font-medium text-navy">
                    {formatAppTime(selected.requestedTime)}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Reason</dt>
                  <dd className="text-navy">{selected.reason}</dd>
                </div>
              </dl>

              {selected.status === "PENDING" ? (
                <>
                  <label className="block text-sm">
                    <span className="font-medium text-navy">Rejection note</span>
                    <textarea
                      value={rejectionNote}
                      onChange={(e) => setRejectionNote(e.target.value)}
                      rows={3}
                      placeholder="Required if rejecting"
                      className="mt-1.5 w-full rounded-lg border border-border px-3 py-2 text-sm"
                    />
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={reviewing}
                      onClick={() => void review("APPROVED")}
                      className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                    >
                      <Check className="h-4 w-4" />
                      Approve
                    </button>
                    <button
                      type="button"
                      disabled={reviewing}
                      onClick={() => void review("REJECTED")}
                      className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-red-600 px-3 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                    >
                      <X className="h-4 w-4" />
                      Reject
                    </button>
                  </div>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">
                  This request has already been {selected.status.toLowerCase()}.
                </p>
              )}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Select a correction request to review details and approve or reject.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
