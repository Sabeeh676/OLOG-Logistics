"use client";

import { Award, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { apiClient } from "@/lib/api/client";
import { formatAppDate } from "@/lib/format/date";
import { SCORECARD_LINES } from "@/lib/amazon-performance/parse";
import type { AmazonPerformanceSnapshotRecord } from "@/lib/amazon-performance/types";
import { cn } from "@/lib/utils";

type PerformanceModuleProps = {
  canManage: boolean;
  canOpenDvic?: boolean;
  tenantName: string | null;
};

type AmazonImportRow = {
  id: string;
  label: string;
  summary: string;
  importedAt: string;
  importedByName: string | null;
};

function standingClass(standing: string | null): string {
  const value = (standing ?? "").toLowerCase();
  if (value.includes("fantastic")) return "bg-emerald-50 text-emerald-800";
  if (value.includes("great") || value.includes("good")) return "bg-sky-50 text-sky-800";
  if (value.includes("fair")) return "bg-amber-50 text-amber-800";
  if (value.includes("poor")) return "bg-red-50 text-red-800";
  return "bg-slate-100 text-slate-700";
}

function MetricCard({
  label,
  standing,
  score,
}: {
  label: string;
  standing: string | null;
  score: number | null;
}) {
  return (
    <div className="rounded-xl border border-border bg-white p-4 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      {score != null ? (
        <p className="mt-2 text-3xl font-bold text-navy">{score}</p>
      ) : null}
      <span
        className={cn(
          "mt-2 inline-flex rounded-full px-2.5 py-1 text-xs font-semibold",
          standingClass(standing)
        )}
      >
        {standing ?? "No data"}
      </span>
    </div>
  );
}

export function PerformanceModule({
  canManage,
  canOpenDvic = false,
  tenantName,
}: PerformanceModuleProps) {
  const [latest, setLatest] = useState<AmazonPerformanceSnapshotRecord | null>(null);
  const [snapshots, setSnapshots] = useState<AmazonPerformanceSnapshotRecord[]>([]);
  const [imports, setImports] = useState<AmazonImportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      if (canManage) {
        const data = await apiClient<{
          latest: AmazonPerformanceSnapshotRecord | null;
          snapshots: AmazonPerformanceSnapshotRecord[];
        }>("/api/v1/amazon-performance");
        setLatest(data.latest);
        setSnapshots(data.snapshots);
        const imported = await apiClient<{ imports: AmazonImportRow[] }>(
          "/api/v1/amazon-imports"
        );
        setImports(imported.imports ?? []);
      } else {
        const data = await apiClient<{
          latest: AmazonPerformanceSnapshotRecord | null;
        }>("/api/v1/amazon-performance/me");
        setLatest(data.latest);
        setSnapshots(data.latest ? [data.latest] : []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load performance.");
    } finally {
      setLoading(false);
    }
  }, [canManage]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-navy">Performance</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Amazon weekly standing{tenantName ? ` for ${tenantName}` : ""}.
            {canManage
              ? " Import from the OLOG Chrome plugin while you are on Amazon."
              : " This is the latest week imported by your company."}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setLoading(true);
            void load();
          }}
          className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-medium text-navy hover:bg-muted"
        >
          <RefreshCw className="h-4 w-4" />
          Refresh
        </button>
      </div>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading performance…</p>
      ) : !latest ? (
        <div className="rounded-xl border border-dashed border-border bg-white p-8 text-center">
          <Award className="mx-auto h-8 w-8 text-orange" />
          <p className="mt-3 text-sm font-medium text-navy">No Amazon week imported yet</p>
          {canManage ? (
            <p className="mt-1 text-sm text-muted-foreground">
              Install the OLOG Amazon plugin, sign in, open an Amazon page, then click Import.
            </p>
          ) : (
            <p className="mt-1 text-sm text-muted-foreground">
              Your manager has not imported this week’s Amazon Performance yet.
            </p>
          )}
        </div>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            {latest.weekLabel ?? "Latest import"}
            {latest.importedAt
              ? ` · Imported ${formatAppDate(latest.importedAt)}`
              : null}
            {latest.importedByName ? ` by ${latest.importedByName}` : null}
          </p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <MetricCard
              label="Overall Standing"
              standing={latest.overallStanding}
              score={latest.overallScore}
            />
            <MetricCard
              label="Safety and Compliance"
              standing={latest.safetyStanding}
              score={null}
            />
            <MetricCard
              label="Quality"
              standing={latest.qualityStanding}
              score={null}
            />
            <MetricCard
              label="Service Reliability"
              standing={latest.reliabilityStanding}
              score={null}
            />
          </div>

          <div className="space-y-4">
            {(["Safety", "Delivery", "Reliability", "Netradyne"] as const).map((group) => {
              const lines = SCORECARD_LINES.filter((line) => line.group === group);
              const byKey = new Map((latest.metrics ?? []).map((metric) => [metric.key, metric]));
              return (
                <section key={group} className="rounded-xl border border-border bg-white p-4 shadow-sm">
                  <h3 className="text-sm font-semibold text-navy">{group}</h3>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {lines.map((line) => {
                      const metric = byKey.get(line.key);
                      const score = metric?.score ?? null;
                      return (
                        <div key={line.key} className="rounded-lg border border-border px-3 py-3">
                          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            {line.label}
                          </p>
                          <p className="mt-1 text-xl font-bold text-navy">
                            {score == null ? "No data" : score}
                          </p>
                          {metric?.standing ? (
                            <p className="mt-1 text-xs font-medium text-muted-foreground">
                              {metric.standing}
                            </p>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>

          {canManage && snapshots.length > 1 ? (
            <div className="rounded-xl border border-border bg-white shadow-sm">
              <div className="border-b border-border px-4 py-3">
                <h3 className="text-sm font-semibold text-navy">Imported weeks</h3>
              </div>
              <div className="divide-y divide-border">
                {snapshots.map((row) => (
                  <div
                    key={row.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
                  >
                    <p className="font-medium text-navy">{row.weekLabel ?? row.weekKey}</p>
                    <p className="text-muted-foreground">
                      {row.overallScore ?? "—"} {row.overallStanding ?? ""}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </>
      )}

      {canManage && imports.length > 0 ? (
        <div className="rounded-xl border border-border bg-white shadow-sm">
          <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
            <h3 className="text-sm font-semibold text-navy">Amazon imports</h3>
            {canOpenDvic ? (
              <div className="flex flex-wrap items-center justify-end gap-3">
                <Link href="/dashboard/dvic" className="text-sm font-medium text-orange">
                  DVIC times
                </Link>
                <Link href="/dashboard/lunch" className="text-sm font-medium text-orange">
                  Lunch breaks
                </Link>
                <Link href="/dashboard/routes" className="text-sm font-medium text-orange">
                  Routes and vans
                </Link>
              </div>
            ) : null}
          </div>
          <div className="divide-y divide-border">
            {imports.map((row) => (
              <div key={row.id} className="px-4 py-3 text-sm">
                <p className="font-medium text-navy">
                  {row.label}
                  <span className="ml-2 font-normal text-muted-foreground">
                    {formatAppDate(row.importedAt)}
                    {row.importedByName ? ` · ${row.importedByName}` : ""}
                  </span>
                </p>
                <p className="mt-1 text-muted-foreground">{row.summary}</p>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
