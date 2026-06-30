"use client";

import { ScrollText } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { apiClient } from "@/lib/api/client";
import type { AdminTenantRecord } from "@/lib/admin/tenants";
import type { AuditLogListResult, AuditLogRecord } from "@/lib/audit/types";
import { AUDIT_ACTIONS, AUDIT_ACTION_LABELS } from "@/lib/audit/types";
import { formatAppDate, formatAppTime } from "@/lib/format/date";
import { cn } from "@/lib/utils";

type GlobalAuditModuleProps = {
  tenants: AdminTenantRecord[];
};

const ACTION_OPTIONS = Object.values(AUDIT_ACTIONS).map((action) => ({
  value: action,
  label: AUDIT_ACTION_LABELS[action],
}));

export function GlobalAuditModule({ tenants }: GlobalAuditModuleProps) {
  const [tenantId, setTenantId] = useState("");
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
      if (tenantId) params.set("tenantId", tenantId);
      if (action) params.set("action", action);
      if (startDate) params.set("startDate", startDate);
      if (endDate) params.set("endDate", endDate);

      const data = await apiClient<AuditLogListResult>(
        `/api/v1/admin/audit-logs?${params.toString()}`
      );
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load audit logs.");
    } finally {
      setLoading(false);
    }
  }, [action, endDate, page, startDate, tenantId]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  function formatActor(log: AuditLogRecord): string {
    if (log.userName) return log.userName;
    if (log.userEmail) return log.userEmail;
    return "System";
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <ScrollText className="h-6 w-6 text-navy" />
            <h2 className="text-2xl font-bold tracking-tight text-navy">Global Audit Log</h2>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Cross-tenant compliance trail for root system administrators.
          </p>
        </div>
        <Link
          href="/admin/tenants"
          className="rounded-lg border border-border px-3 py-2 text-sm font-medium text-navy hover:bg-muted/50"
        >
          Tenant management
        </Link>
      </div>

      <div className="grid gap-3 rounded-xl border border-border bg-white p-4 shadow-sm md:grid-cols-4">
        <label className="text-sm">
          <span className="font-medium text-navy">Tenant</span>
          <select
            value={tenantId}
            onChange={(e) => {
              setTenantId(e.target.value);
              setPage(1);
            }}
            className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm"
          >
            <option value="">All tenants</option>
            {tenants.map((tenant) => (
              <option key={tenant.id} value={tenant.id}>
                {tenant.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="font-medium text-navy">Action</span>
          <select
            value={action}
            onChange={(e) => {
              setAction(e.target.value);
              setPage(1);
            }}
            className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm"
          >
            <option value="">All actions</option>
            {ACTION_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="font-medium text-navy">Start date</span>
          <input
            type="date"
            value={startDate}
            onChange={(e) => {
              setStartDate(e.target.value);
              setPage(1);
            }}
            className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm"
          />
        </label>
        <label className="text-sm">
          <span className="font-medium text-navy">End date</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => {
              setEndDate(e.target.value);
              setPage(1);
            }}
            className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm"
          />
        </label>
      </div>

      {error ? (
        <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>
      ) : null}

      <div className="overflow-hidden rounded-xl border border-border bg-white shadow-sm">
        <table className="min-w-full text-sm">
          <thead className="bg-canvas text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-3">When</th>
              <th className="px-4 py-3">Tenant</th>
              <th className="px-4 py-3">Actor</th>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">Entity</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                  Loading audit events…
                </td>
              </tr>
            ) : result?.logs.length ? (
              result.logs.map((log) => (
                <tr key={log.id} className="border-t border-border">
                  <td className="px-4 py-3 whitespace-nowrap">
                    {formatAppDate(log.createdAt)}
                    <span className="block text-xs text-muted-foreground">
                      {formatAppTime(log.createdAt)}
                    </span>
                  </td>
                  <td className="px-4 py-3">{log.tenantName ?? log.tenantId.slice(0, 8)}</td>
                  <td className="px-4 py-3">{formatActor(log)}</td>
                  <td className="px-4 py-3">
                    {AUDIT_ACTION_LABELS[log.action as keyof typeof AUDIT_ACTION_LABELS] ??
                      log.action}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {log.entityType}
                    {log.entityId ? ` · ${log.entityId.slice(0, 8)}` : ""}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                  No audit events match these filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between text-sm">
        <p className="text-muted-foreground">
          {result ? `${result.total} event(s)` : "—"}
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={page <= 1 || loading}
            onClick={() => setPage((value) => Math.max(1, value - 1))}
            className="rounded-lg border border-border px-3 py-1.5 disabled:opacity-50"
          >
            Previous
          </button>
          <span className="px-2 py-1.5 text-muted-foreground">
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages || loading}
            onClick={() => setPage((value) => value + 1)}
            className="rounded-lg border border-border px-3 py-1.5 disabled:opacity-50"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
