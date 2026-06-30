"use client";

import { Landmark, RefreshCw } from "lucide-react";
import { useCallback, useState } from "react";
import { apiClient } from "@/lib/api/client";
import type { PayrollExportLogRecord } from "@/lib/payroll/integration";
import {
  PAYROLL_EXPORT_FORMATS,
  PAYROLL_FORMAT_LABELS,
  type PayrollExportFormat,
} from "@/lib/payroll/types";
import type { TenantSettingsRecord } from "@/lib/tenant-settings/types";
import { cn } from "@/lib/utils";

type PayrollSettingsPanelProps = {
  initialSettings: TenantSettingsRecord;
  initialExportLogs: PayrollExportLogRecord[];
  onSettingsChange?: (settings: TenantSettingsRecord) => void;
};

export function PayrollSettingsPanel({
  initialSettings,
  initialExportLogs,
  onSettingsChange,
}: PayrollSettingsPanelProps) {
  const [settings, setSettings] = useState(initialSettings);
  const [logs, setLogs] = useState(initialExportLogs);
  const [saving, setSaving] = useState(false);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const refreshLogs = useCallback(async () => {
    setLoadingLogs(true);
    try {
      const data = await apiClient<PayrollExportLogRecord[]>(
        "/api/v1/payroll/exports?limit=15"
      );
      setLogs(data);
    } finally {
      setLoadingLogs(false);
    }
  }, []);

  async function saveIntegration(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");

    try {
      const updated = await apiClient<TenantSettingsRecord>(
        "/api/v1/tenant-settings",
        {
          method: "PATCH",
          body: JSON.stringify({
            defaultPayrollFormat: settings.defaultPayrollFormat,
          }),
        }
      );
      setSettings(updated);
      onSettingsChange?.(updated);
      setMessage("Default payroll provider saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save payroll settings.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={saveIntegration}
        className="rounded-xl border border-border bg-white p-6 shadow-sm"
      >
        <div className="mb-4 flex items-center gap-2">
          <Landmark className="h-5 w-5 text-orange" />
          <h2 className="text-lg font-semibold text-navy">Payroll integration</h2>
        </div>
        <p className="mb-4 text-sm text-muted-foreground">
          Deputy-style handoff: choose your payroll provider export format. Download
          CSV from Payroll Export and import into ADP, QuickBooks, Gusto, or Paychex.
        </p>

        <label className="mb-1.5 block text-sm font-medium text-navy">
          Default export format
        </label>
        <select
          value={settings.defaultPayrollFormat}
          onChange={(e) =>
            setSettings((current) => ({
              ...current,
              defaultPayrollFormat: e.target.value,
            }))
          }
          className="w-full max-w-md rounded-lg border border-border px-3 py-2 text-sm"
        >
          {PAYROLL_EXPORT_FORMATS.map((format) => (
            <option key={format} value={format}>
              {PAYROLL_FORMAT_LABELS[format]}
            </option>
          ))}
        </select>

        {error && (
          <p className="mt-4 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        )}
        {message && (
          <p className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            {message}
          </p>
        )}

        <button
          type="submit"
          disabled={saving}
          className="mt-4 rounded-lg bg-orange px-4 py-2.5 text-sm font-semibold text-orange-foreground hover:bg-orange-hover disabled:opacity-60"
        >
          {saving ? "Saving…" : "Save payroll provider"}
        </button>
      </form>

      <div className="rounded-xl border border-border bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h3 className="font-semibold text-navy">Recent exports</h3>
          <button
            type="button"
            onClick={() => void refreshLogs()}
            disabled={loadingLogs}
            className={cn(
              "inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-navy",
              loadingLogs && "opacity-60"
            )}
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>
        </div>
        {logs.length === 0 ? (
          <p className="p-6 text-sm text-muted-foreground">No payroll exports yet.</p>
        ) : (
          <ul className="divide-y divide-border">
            {logs.map((log) => (
              <li key={log.id} className="px-4 py-3 text-sm">
                <p className="font-medium text-navy">
                  {PAYROLL_FORMAT_LABELS[log.format as PayrollExportFormat]} ·{" "}
                  {log.periodStart} → {log.periodEnd}
                </p>
                <p className="text-muted-foreground">
                  {log.rowCount} employees · {log.filename}
                  {log.exportedByEmail ? ` · ${log.exportedByEmail}` : ""}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
