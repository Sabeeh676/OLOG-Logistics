"use client";

import { Download, Landmark, RefreshCw } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { apiClient } from "@/lib/api/client";
import { formatAppDateRange } from "@/lib/format/date";
import { formatMoney } from "@/lib/payroll/calculate";
import type { PayrollPreviewResult } from "@/lib/payroll/service";
import {
  PAYROLL_EXPORT_FORMATS,
  PAYROLL_FORMAT_LABELS,
  type PayrollExportFormat,
} from "@/lib/payroll/types";
import { formatHours } from "@/lib/timesheets/types";
import { cn } from "@/lib/utils";

type PayrollModuleProps = {
  defaultPeriodStart: string;
  defaultPeriodEnd: string;
  defaultFormat?: PayrollExportFormat;
  tenantName: string | null;
};

export function PayrollModule({
  defaultPeriodStart,
  defaultPeriodEnd,
  defaultFormat = "STANDARD",
  tenantName,
}: PayrollModuleProps) {
  const [periodStart, setPeriodStart] = useState(defaultPeriodStart);
  const [periodEnd, setPeriodEnd] = useState(defaultPeriodEnd);
  const [format, setFormat] = useState<PayrollExportFormat>(defaultFormat);
  const [preview, setPreview] = useState<PayrollPreviewResult | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const periodLabel = useMemo(() => {
    if (!periodStart || !periodEnd) return "";
    const start = new Date(`${periodStart}T12:00:00`);
    const end = new Date(`${periodEnd}T12:00:00`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return "";
    return formatAppDateRange(start, end);
  }, [periodStart, periodEnd]);

  const loadPreview = useCallback(async () => {
    setLoadingPreview(true);
    setError("");
    setMessage("");
    try {
      const data = await apiClient<PayrollPreviewResult>(
        `/api/v1/payroll/export?periodStart=${encodeURIComponent(periodStart)}&periodEnd=${encodeURIComponent(periodEnd)}&format=${format}`
      );
      setPreview(data);
    } catch (err) {
      setPreview(null);
      setError(err instanceof Error ? err.message : "Failed to load payroll preview.");
    } finally {
      setLoadingPreview(false);
    }
  }, [format, periodEnd, periodStart]);

  const downloadCsv = useCallback(async () => {
    setExporting(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/v1/payroll/export", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ periodStart, periodEnd, format }),
      });

      if (!response.ok) {
        const body = (await response.json()) as { error?: string };
        throw new Error(body.error ?? "Payroll export failed.");
      }

      const blob = await response.blob();
      const disposition = response.headers.get("Content-Disposition");
      const filenameMatch = disposition?.match(/filename="([^"]+)"/);
      const filename = filenameMatch?.[1] ?? "olog-payroll-export.csv";
      const exportedCount = response.headers.get("X-Exported-Count");

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);

      setMessage(
        exportedCount
          ? `Exported ${exportedCount} approved timesheet(s) as ${PAYROLL_FORMAT_LABELS[format]} and locked them for payroll.`
          : "Payroll file downloaded and timesheets locked."
      );

      await loadPreview();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Payroll export failed.");
    } finally {
      setExporting(false);
    }
  }, [format, loadPreview, periodEnd, periodStart]);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <Landmark className="h-6 w-6 text-orange" />
          <h2 className="text-2xl font-bold tracking-tight text-navy">Payroll Export</h2>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          {tenantName
            ? `Deputy-style payroll handoff for ${tenantName} — hours, pay calculations, and provider-ready CSV.`
            : "Export approved timesheets with pay calculations to ADP, Gusto, QuickBooks, Paychex, or standard CSV."}
        </p>
      </div>

      <div className="rounded-2xl border border-border bg-white p-5 shadow-sm">
        <h3 className="text-sm font-semibold text-navy">Pay period & provider</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          Only <span className="font-medium">Approved</span> timesheets are included. Export
          locks them as <span className="font-medium">Exported</span>.
        </p>

        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="space-y-1.5 text-sm">
            <span className="font-medium text-navy">Period start</span>
            <input
              type="date"
              value={periodStart}
              onChange={(event) => setPeriodStart(event.target.value)}
              className="w-full rounded-lg border border-border px-3 py-2 text-sm"
            />
          </label>
          <label className="space-y-1.5 text-sm">
            <span className="font-medium text-navy">Period end</span>
            <input
              type="date"
              value={periodEnd}
              onChange={(event) => setPeriodEnd(event.target.value)}
              className="w-full rounded-lg border border-border px-3 py-2 text-sm"
            />
          </label>
          <label className="space-y-1.5 text-sm lg:col-span-2">
            <span className="font-medium text-navy">Export format</span>
            <select
              value={format}
              onChange={(event) =>
                setFormat(event.target.value as PayrollExportFormat)
              }
              className="w-full rounded-lg border border-border px-3 py-2 text-sm"
            >
              {PAYROLL_EXPORT_FORMATS.map((value) => (
                <option key={value} value={value}>
                  {PAYROLL_FORMAT_LABELS[value]}
                </option>
              ))}
            </select>
          </label>
        </div>

        {periodLabel ? (
          <p className="mt-3 text-xs text-muted-foreground">Selected range: {periodLabel}</p>
        ) : null}

        <div className="mt-5 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => void loadPreview()}
            disabled={loadingPreview || !periodStart || !periodEnd}
            className="inline-flex items-center gap-2 rounded-lg border border-border bg-white px-4 py-2 text-sm font-medium text-navy hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={cn("h-4 w-4", loadingPreview && "animate-spin")} />
            Generate Preview
          </button>
          <button
            type="button"
            onClick={() => void downloadCsv()}
            disabled={exporting || !preview || preview.rows.length === 0}
            className="inline-flex items-center gap-2 rounded-lg bg-orange px-4 py-2 text-sm font-semibold text-white hover:bg-orange/90 disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            {exporting ? "Exporting…" : `Download ${PAYROLL_FORMAT_LABELS[format]}`}
          </button>
        </div>

        {error ? (
          <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
        ) : null}
        {message ? (
          <p className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            {message}
          </p>
        ) : null}
      </div>

      {preview ? (
        <div className="rounded-2xl border border-border bg-white shadow-sm">
          <div className="flex flex-col gap-2 border-b border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="font-semibold text-navy">Payroll preview</h3>
              <p className="text-xs text-muted-foreground">
                {preview.rows.length} employee timesheet
                {preview.rows.length === 1 ? "" : "s"} · {PAYROLL_FORMAT_LABELS[preview.format]}
              </p>
              {preview.totals.missingPayRateCount > 0 ? (
                <p className="mt-1 text-xs text-amber-700">
                  {preview.totals.missingPayRateCount} employee
                  {preview.totals.missingPayRateCount === 1 ? "" : "s"} missing hourly rate —
                  set rates under Employees for accurate gross pay.
                </p>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-4 text-sm">
              <span>
                <span className="text-muted-foreground">Regular:</span>{" "}
                <strong>{formatHours(preview.totals.regularHours)}</strong>
              </span>
              <span>
                <span className="text-muted-foreground">OT:</span>{" "}
                <strong>{formatHours(preview.totals.overtimeHours)}</strong>
              </span>
              <span>
                <span className="text-muted-foreground">Holiday:</span>{" "}
                <strong>{formatHours(preview.totals.holidayHours)}</strong>
              </span>
              <span>
                <span className="text-muted-foreground">Gross:</span>{" "}
                <strong>{formatMoney(preview.totals.grossPay)}</strong>
              </span>
            </div>
          </div>

          {preview.rows.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-muted-foreground">
              No approved timesheets found for this pay period.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-5 py-3 font-medium">Employee</th>
                    <th className="px-5 py-3 font-medium">Payroll ID</th>
                    <th className="px-5 py-3 font-medium text-right">Regular</th>
                    <th className="px-5 py-3 font-medium text-right">OT</th>
                    <th className="px-5 py-3 font-medium text-right">2x</th>
                    <th className="px-5 py-3 font-medium text-right">Holiday</th>
                    <th className="px-5 py-3 font-medium text-right">Rate</th>
                    <th className="px-5 py-3 font-medium text-right">Gross pay</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {preview.rows.map((row) => (
                    <tr key={row.timesheetId} className="hover:bg-slate-50/80">
                      <td className="px-5 py-3 font-medium text-navy">{row.employeeName}</td>
                      <td className="px-5 py-3 text-muted-foreground">
                        {row.payrollId ?? row.employeeCode}
                      </td>
                      <td className="px-5 py-3 text-right">{formatHours(row.regularHours)}</td>
                      <td className="px-5 py-3 text-right">{formatHours(row.overtimeHours)}</td>
                      <td className="px-5 py-3 text-right">
                        {formatHours(row.doubleTimeHours)}
                      </td>
                      <td className="px-5 py-3 text-right">
                        {formatHours(row.holidayHours)}
                      </td>
                      <td className="px-5 py-3 text-right">
                        {row.pay.missingPayRate ? (
                          <span className="text-amber-700">—</span>
                        ) : (
                          formatMoney(row.pay.hourlyRate)
                        )}
                      </td>
                      <td className="px-5 py-3 text-right font-medium text-navy">
                        {formatMoney(row.pay.grossPay)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
