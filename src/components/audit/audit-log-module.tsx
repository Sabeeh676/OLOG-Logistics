"use client";

import { RefreshCw, ScrollText } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { apiClient } from "@/lib/api/client";
import type { AuditLogListResult, AuditLogRecord } from "@/lib/audit/types";
import { AUDIT_ACTIONS, AUDIT_ACTION_LABELS } from "@/lib/audit/types";
import { formatAppDate, formatAppTime } from "@/lib/format/date";
import { cn } from "@/lib/utils";

type AuditUserOption = {
  id: string;
  email: string;
  label: string;
};

type AuditLogModuleProps = {
  tenantName: string | null;
  users: AuditUserOption[];
};

const ACTION_OPTIONS = Object.values(AUDIT_ACTIONS).map((action) => ({
  value: action,
  label: AUDIT_ACTION_LABELS[action],
}));

export function AuditLogModule({ tenantName, users }: AuditLogModuleProps) {
  const [userId, setUserId] = useState("");
  const [action, setAction] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<AuditLogListResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const totalPages = useMemo(() => {
    if (!result) return 1;
    return Math.max(1, Math.ceil(result.total / result.pageSize));
  }, [result]);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      params.set("page", String(page));
      params.set("pageSize", "50");
      if (userId) params.set("userId", userId);
      if (action) params.set("action", action);
      if (startDate) params.set("startDate", startDate);
      if (endDate) params.set("endDate", endDate);

      const data = await apiClient<AuditLogListResult>(
        `/api/v1/audit-logs?${params.toString()}`
      );
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load audit logs.");
    } finally {
      setLoading(false);
    }
  }, [action, endDate, page, startDate, userId]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  function formatActor(log: AuditLogRecord): string {
    if (log.userName) return log.userName;
    if (log.userEmail) return log.userEmail;
    return "System";
  }

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <ScrollText className="h-6 w-6 text-navy" />
          <h2 className="text-2xl font-bold tracking-tight text-navy">Audit Log</h2>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          Security and compliance trail for logins, shift edits, approvals, and payroll
          exports
          {tenantName ? ` · ${tenantName}` : ""}.
        </p>
      </div>

      <div className="rounded-xl border border-border bg-white p-4 shadow-sm">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <label className="block text-sm">
            <span className="font-medium text-navy">User</span>
            <select
              value={userId}
              onChange={(event) => {
                setPage(1);
                setUserId(event.target.value);
              }}
              className="mt-1 block w-full rounded-lg border border-border px-3 py-2 text-sm"
            >
              <option value="">All users</option>
              {users.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.label}
                </option>
              ))}
            </select>
          </label>

          <label className="block text-sm">
            <span className="font-medium text-navy">Action type</span>
            <select
              value={action}
              onChange={(event) => {
                setPage(1);
                setAction(event.target.value);
              }}
              className="mt-1 block w-full rounded-lg border border-border px-3 py-2 text-sm"
            >
              <option value="">All actions</option>
              {ACTION_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <label className="block text-sm">
            <span className="font-medium text-navy">Start date</span>
            <input
              type="date"
              value={startDate}
              onChange={(event) => {
                setPage(1);
                setStartDate(event.target.value);
              }}
              className="mt-1 block w-full rounded-lg border border-border px-3 py-2 text-sm"
            />
          </label>

          <label className="block text-sm">
            <span className="font-medium text-navy">End date</span>
            <input
              type="date"
              value={endDate}
              onChange={(event) => {
                setPage(1);
                setEndDate(event.target.value);
              }}
              className="mt-1 block w-full rounded-lg border border-border px-3 py-2 text-sm"
            />
          </label>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void loadLogs()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white hover:bg-navy/90 disabled:opacity-60"
          >
            <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
            {loading ? "Loading…" : "Refresh"}
          </button>
        </div>
      </div>

      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      <div className="overflow-hidden rounded-xl border border-border bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-muted/40 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Entity</th>
                <th className="px-4 py-3">IP / Device</th>
              </tr>
            </thead>
            <tbody>
              {result?.logs.length ? (
                result.logs.map((log) => (
                  <tr key={log.id} className="border-t border-border">
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div>{formatAppDate(log.createdAt)}</div>
                      <div className="text-xs text-muted-foreground">
                        {formatAppTime(log.createdAt)}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-navy">{formatActor(log)}</div>
                      {log.userEmail ? (
                        <div className="text-xs text-muted-foreground">{log.userEmail}</div>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      {AUDIT_ACTION_LABELS[log.action as keyof typeof AUDIT_ACTION_LABELS] ??
                        log.action}
                    </td>
                    <td className="px-4 py-3">
                      <div>{log.entityType}</div>
                      {log.entityId ? (
                        <div className="text-xs text-muted-foreground font-mono">
                          {log.entityId.slice(0, 8)}…
                        </div>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 max-w-xs truncate text-xs text-muted-foreground">
                      {log.ipAddress ?? "—"}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-10 text-center text-sm text-muted-foreground"
                  >
                    {loading ? "Loading audit events…" : "No audit events match your filters."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {result ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 text-sm">
            <p className="text-muted-foreground">
              Showing page {result.page} of {totalPages} · {result.total} total event
              {result.total === 1 ? "" : "s"}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1 || loading}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                className="rounded-lg border border-border px-3 py-1.5 disabled:opacity-50"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages || loading}
                onClick={() => setPage((current) => current + 1)}
                className="rounded-lg border border-border px-3 py-1.5 disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
