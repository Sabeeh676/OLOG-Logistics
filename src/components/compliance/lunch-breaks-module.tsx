"use client";

import { Clock, RefreshCw } from "lucide-react";
import { useMemo, useState } from "react";
import { apiClient } from "@/lib/api/client";
import {
  buildLunchBreakRows,
  LUNCH_SHORT_UNDER_MINUTES,
  lunchStatusLabel,
  type LunchBreakStatus,
} from "@/lib/amazon-imports/lunch";
import { formatAppDate } from "@/lib/format/date";
import { cn } from "@/lib/utils";

type LunchCapture = {
  id: string;
  summary: string;
  items: {
    label: string;
    detail: string | null;
    mealGapMinutes?: number | null;
    amazonMealMinutes?: number | null;
  }[];
  importedAt: string;
  importedByName: string | null;
};

type LunchBreaksModuleProps = {
  tenantName: string | null;
  initialCaptures: LunchCapture[];
};

function statusClass(status: LunchBreakStatus): string {
  if (status === "ok") return "bg-emerald-50 text-emerald-800";
  if (status === "short" || status === "check_times") return "bg-amber-50 text-amber-800";
  return "bg-red-50 text-red-800";
}

export function LunchBreaksModule({ tenantName, initialCaptures }: LunchBreaksModuleProps) {
  const [captures, setCaptures] = useState(initialCaptures);
  const [selectedId, setSelectedId] = useState<string | null>(
    initialCaptures.find((row) => /scan gap|longest gap/i.test(row.summary))?.id ??
      initialCaptures[0]?.id ??
      null
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function refresh() {
    setLoading(true);
    setError("");
    try {
      const data = await apiClient<{ imports: LunchCapture[] }>(
        "/api/v1/amazon-imports?kind=meal_break"
      );
      setCaptures(data.imports);
      setSelectedId((current) => {
        if (current && data.imports.some((row) => row.id === current)) return current;
        return data.imports[0]?.id ?? null;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load lunch breaks.");
    } finally {
      setLoading(false);
    }
  }

  const selected = captures.find((row) => row.id === selectedId) ?? null;
  const rows = useMemo(
    () => (selected ? buildLunchBreakRows(selected.items) : []),
    [selected]
  );
  const issueCount = rows.filter((row) => row.status !== "ok").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-navy">Lunch breaks</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Meal break is the long gap when a driver is not scanning. Amazon meal break is the
            break Amazon recorded{tenantName ? ` for ${tenantName}` : ""}. Under{" "}
            {LUNCH_SHORT_UNDER_MINUTES} minutes is marked short.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            void refresh();
          }}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-medium text-navy hover:bg-muted disabled:opacity-60"
        >
          <RefreshCw className="h-4 w-4" />
          Refresh
        </button>
      </div>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      {!selected ? (
        <div className="rounded-xl border border-dashed border-border bg-white p-8 text-center">
          <Clock className="mx-auto h-8 w-8 text-orange" />
          <p className="mt-3 text-sm font-medium text-navy">No lunch import yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Open the Amazon page that shows meal breaks, then import it with the OLOG Chrome plugin.
          </p>
        </div>
      ) : (
        <>
          <div className="rounded-xl border border-border bg-white p-4 shadow-sm">
            <p className="text-sm font-medium text-navy">
              Imported {formatAppDate(selected.importedAt)}
              {selected.importedByName ? ` by ${selected.importedByName}` : ""}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">{selected.summary}</p>
            {rows.length > 0 ? (
              <p className="mt-2 text-sm text-navy">
                {issueCount === 0
                  ? "Every lunch in this import has a time."
                  : `${issueCount} lunch break${issueCount === 1 ? "" : "s"} to check.`}
              </p>
            ) : null}
          </div>

          {rows.length === 0 ? (
            /Breaks:/i.test(selected.summary) ? null : (
            <div className="rounded-xl border border-dashed border-border bg-white p-8 text-center">
              <p className="text-sm font-medium text-navy">Clock times were not readable yet</p>
              <p className="mt-1 text-sm text-muted-foreground">
                The page was saved. Import it again after the lunch table is on screen.
              </p>
            </div>
            )
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border bg-white shadow-sm">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="border-b border-border bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Driver</th>
                    <th className="px-4 py-3 font-semibold">Meal break</th>
                    <th className="px-4 py-3 font-semibold">Amazon meal break</th>
                    <th className="px-4 py-3 font-semibold">Clock in</th>
                    <th className="px-4 py-3 font-semibold">Clock out</th>
                    <th className="px-4 py-3 font-semibold">Length</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rows.map((row, index) => (
                    <tr key={`${row.subject}-${row.clockIn ?? ""}-${row.clockOut ?? ""}-${index}`}>
                      <td className="px-4 py-3 font-medium text-navy">{row.subject}</td>
                      <td className="px-4 py-3 text-navy">{row.mealGapLabel ?? "—"}</td>
                      <td className="px-4 py-3 text-navy">{row.amazonMealLabel ?? "—"}</td>
                      <td className="px-4 py-3 text-navy">{row.clockIn ?? "—"}</td>
                      <td className="px-4 py-3 text-navy">{row.clockOut ?? "—"}</td>
                      <td className="px-4 py-3 text-navy">{row.lengthLabel ?? "—"}</td>
                      <td className="px-4 py-3">
                        <span
                          className={cn(
                            "inline-flex rounded-full px-2.5 py-1 text-xs font-semibold",
                            statusClass(row.status)
                          )}
                        >
                          {lunchStatusLabel(row.status)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {captures.length > 1 ? (
            <div className="rounded-xl border border-border bg-white shadow-sm">
              <div className="border-b border-border px-4 py-3">
                <h3 className="text-sm font-semibold text-navy">Imported days</h3>
              </div>
              <div className="divide-y divide-border">
                {captures.map((row) => (
                  <button
                    key={row.id}
                    type="button"
                    onClick={() => setSelectedId(row.id)}
                    className={cn(
                      "block w-full px-4 py-3 text-left text-sm hover:bg-muted/40",
                      row.id === selected.id && "bg-muted/40"
                    )}
                  >
                    <p className="font-medium text-navy">
                      {formatAppDate(row.importedAt)}
                      {row.importedByName ? ` · ${row.importedByName}` : ""}
                    </p>
                    <p className="mt-1 text-muted-foreground">{row.summary}</p>
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
