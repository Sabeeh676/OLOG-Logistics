"use client";

import { AlertCircle, Plus, RefreshCw } from "lucide-react";
import { useCallback, useState } from "react";
import { apiClient } from "@/lib/api/client";
import {
  CORRECTION_STATUS_LABELS,
  CORRECTION_STATUS_STYLES,
  CORRECTION_TYPE_LABELS,
  type TimecardCorrectionRecord,
} from "@/lib/attendance/correction-types";
import { formatAppTime } from "@/lib/format/date";
import { cn } from "@/lib/utils";

type TimecardCorrectionFormProps = {
  onSubmitted?: () => void;
};

export function TimecardCorrectionForm({ onSubmitted }: TimecardCorrectionFormProps) {
  const [corrections, setCorrections] = useState<TimecardCorrectionRecord[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [requestedType, setRequestedType] = useState<"CLOCK_IN" | "CLOCK_OUT">(
    "CLOCK_IN"
  );
  const [requestedTime, setRequestedTime] = useState("");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadCorrections = useCallback(async () => {
    setRefreshing(true);
    setError("");
    try {
      const data = await apiClient<{ corrections: TimecardCorrectionRecord[] }>(
        "/api/v1/attendance/corrections/me"
      );
      setCorrections(data.corrections);
      setLoaded(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load corrections.");
    } finally {
      setRefreshing(false);
    }
  }, []);

  const submitCorrection = useCallback(async () => {
    if (!requestedTime.trim()) {
      setError("Requested date and time are required.");
      return;
    }
    if (!reason.trim()) {
      setError("Please provide a reason for the correction.");
      return;
    }

    setSubmitting(true);
    setError("");
    setMessage("");
    try {
      const isoTime = new Date(requestedTime).toISOString();
      const data = await apiClient<{ correction: TimecardCorrectionRecord; message: string }>(
        "/api/v1/attendance/corrections/me",
        {
          method: "POST",
          body: JSON.stringify({
            requestedType,
            requestedTime: isoTime,
            reason: reason.trim(),
          }),
        }
      );
      setCorrections((current) => [data.correction, ...current]);
      setMessage(data.message);
      setShowForm(false);
      setRequestedTime("");
      setReason("");
      setRequestedType("CLOCK_IN");
      onSubmitted?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit correction.");
    } finally {
      setSubmitting(false);
    }
  }, [onSubmitted, reason, requestedTime, requestedType]);

  return (
    <div className="rounded-xl border border-border bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-navy">Missed punch correction</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Request a supervisor-approved fix for a missed or incorrect clock-in/out.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void loadCorrections()}
            className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-medium text-navy hover:bg-muted/50"
          >
            <RefreshCw className={cn("h-4 w-4", refreshing && "animate-spin")} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => {
              setShowForm((open) => !open);
              if (!loaded) void loadCorrections();
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-orange px-3 py-2 text-sm font-semibold text-orange-foreground hover:bg-orange-hover"
          >
            <Plus className="h-4 w-4" />
            Request correction
          </button>
        </div>
      </div>

      {showForm ? (
        <div className="mt-4 space-y-4 rounded-xl border border-border bg-canvas p-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="font-medium text-navy">Punch type</span>
              <select
                value={requestedType}
                onChange={(e) =>
                  setRequestedType(e.target.value as "CLOCK_IN" | "CLOCK_OUT")
                }
                className="mt-1.5 w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
              >
                <option value="CLOCK_IN">Clock In</option>
                <option value="CLOCK_OUT">Clock Out</option>
              </select>
            </label>
            <label className="block text-sm">
              <span className="font-medium text-navy">Correct date & time</span>
              <input
                type="datetime-local"
                value={requestedTime}
                onChange={(e) => setRequestedTime(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
              />
            </label>
          </div>
          <label className="block text-sm">
            <span className="font-medium text-navy">Reason</span>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              placeholder="Explain what happened (e.g. forgot to clock in at depot)"
              className="mt-1.5 w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
            />
          </label>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => void submitCorrection()}
              className="rounded-lg bg-orange px-4 py-2 text-sm font-semibold text-orange-foreground hover:bg-orange-hover disabled:opacity-60"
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

      {error ? (
        <p className="mt-4 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          {message}
        </p>
      ) : null}

      {loaded && corrections.length > 0 ? (
        <div className="mt-4 space-y-2">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Your correction requests
          </p>
          {corrections.slice(0, 5).map((correction) => (
            <div
              key={correction.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-sm"
            >
              <div>
                <span className="font-medium text-navy">
                  {CORRECTION_TYPE_LABELS[correction.requestedType as "CLOCK_IN" | "CLOCK_OUT"]}
                </span>
                <span className="text-muted-foreground">
                  {" "}
                  · {formatAppTime(correction.requestedTime)}
                </span>
              </div>
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-xs font-semibold",
                  CORRECTION_STATUS_STYLES[correction.status]
                )}
              >
                {CORRECTION_STATUS_LABELS[correction.status]}
              </span>
            </div>
          ))}
        </div>
      ) : loaded && corrections.length === 0 ? (
        <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
          <AlertCircle className="h-4 w-4" />
          No correction requests yet.
        </p>
      ) : null}
    </div>
  );
}
