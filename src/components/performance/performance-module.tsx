"use client";

import { Award, RefreshCw, Upload } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiClient } from "@/lib/api/client";
import { uploadPerformanceWeekBundle } from "@/lib/amazon-performance/upload-week-files";
import { formatAppDate } from "@/lib/format/date";
import { SCORECARD_LINES } from "@/lib/amazon-performance/parse";
import type { PerformanceWeekBoard } from "@/lib/amazon-performance/week-board";
import type { AmazonPerformanceSnapshotRecord } from "@/lib/amazon-performance/types";
import { cn } from "@/lib/utils";

type PerformanceModuleProps = {
  canManage: boolean;
  canOpenDvic?: boolean;
  tenantName: string | null;
};

type Tab = "scorecard" | "drivers" | "leaderboard" | "coaching";
type LeaderTab = "rts" | "feedback" | "dsb" | "concessions" | "pod" | "netradyne" | "overall";
type CoachingTab = "log" | "impact";

const TABS: Array<{ id: Tab; label: string }> = [
  { id: "scorecard", label: "Company Scorecard" },
  { id: "drivers", label: "Driver Performance" },
  { id: "leaderboard", label: "Weekly Leaderboard" },
  { id: "coaching", label: "Coaching" },
];

const LEADER_TABS: Array<{ id: LeaderTab; label: string }> = [
  { id: "feedback", label: "Feedback" },
  { id: "dsb", label: "DSB" },
  { id: "concessions", label: "Concessions" },
  { id: "pod", label: "POD" },
  { id: "rts", label: "DCR" },
  { id: "netradyne", label: "Netradyne" },
  { id: "overall", label: "Overall" },
];

function standingClass(standing: string | null): string {
  const value = (standing ?? "").toLowerCase();
  if (value.includes("fantastic") || value.includes("platinum")) return "bg-emerald-50 text-emerald-800";
  if (value.includes("great") || value.includes("good") || value.includes("gold")) return "bg-sky-50 text-sky-800";
  if (value.includes("silver")) return "bg-slate-100 text-slate-700";
  if (value.includes("fair") || value.includes("bronze")) return "bg-amber-50 text-amber-800";
  if (value.includes("poor")) return "bg-red-50 text-red-800";
  return "bg-slate-100 text-slate-700";
}

function unitFor(key: string): string {
  if (key === "seatbelt" || key === "speeding" || key === "following" || key === "sign" || key === "distraction") {
    return "events/100 trips";
  }
  if (key === "dcr" || key === "cdf" || key === "escalation" || key === "dsb") return "DPMO";
  if (key === "pod") return "%";
  return "";
}

function weekNumber(label: string | null | undefined): string | null {
  const match = label?.match(/Week\s+(\d+)/i);
  return match ? match[1] : null;
}

function MetricCard({
  label,
  score,
  standing,
  unit,
}: {
  label: string;
  score: number | null;
  standing: string | null;
  unit: string;
}) {
  return (
    <div className="rounded-lg border border-border bg-slate-50 px-3 py-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
      <div className="mt-2 flex items-end justify-between gap-2">
        <p className="text-xl font-bold text-navy">
          {score == null ? "—" : score}
          {score != null && unit ? (
            <span className="ml-1 text-xs font-medium text-muted-foreground">{unit}</span>
          ) : null}
        </p>
        <span className={cn("inline-flex rounded-full px-2.5 py-1 text-xs font-semibold", standingClass(standing))}>
          {standing ?? "No data"}
        </span>
      </div>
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
  const [board, setBoard] = useState<PerformanceWeekBoard | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("scorecard");
  const [leaderTab, setLeaderTab] = useState<LeaderTab>("feedback");
  const [coachingTab, setCoachingTab] = useState<CoachingTab>("log");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"score" | "name">("score");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [importNotice, setImportNotice] = useState("");
  const [uploading, setUploading] = useState(false);
  const [weekHint, setWeekHint] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setError("");
    try {
      if (canManage) {
        const data = await apiClient<{
          latest: AmazonPerformanceSnapshotRecord | null;
          snapshots: AmazonPerformanceSnapshotRecord[];
          board: PerformanceWeekBoard;
        }>("/api/v1/amazon-performance");
        setLatest(data.latest);
        setSnapshots(data.snapshots);
        setBoard(data.board);
        setSelectedId((current) => current ?? data.latest?.id ?? null);
      } else {
        const data = await apiClient<{
          latest: AmazonPerformanceSnapshotRecord | null;
        }>("/api/v1/amazon-performance/me");
        setLatest(data.latest);
        setSnapshots(data.latest ? [data.latest] : []);
        setBoard(null);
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

  const selected = snapshots.find((row) => row.id === selectedId) ?? latest;
  const metrics = new Map((selected?.metrics ?? []).map((metric) => [metric.key, metric]));
  const focus = SCORECARD_LINES.filter((line) => {
    const standing = metrics.get(line.key)?.standing?.toLowerCase() ?? "";
    return standing && !standing.includes("fantastic") && standing !== "no data";
  }).slice(0, 3);
  const boardMatchesWeek =
    !weekNumber(selected?.weekLabel) ||
    !weekNumber(board?.weekLabel) ||
    weekNumber(selected?.weekLabel) === weekNumber(board?.weekLabel);
  const weekBoard = boardMatchesWeek ? board : null;

  const drivers = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const rows = [...(weekBoard?.drivers ?? [])];
    rows.sort((a, b) =>
      sort === "name"
        ? a.name.localeCompare(b.name)
        : (b.score ?? -1) - (a.score ?? -1) || a.name.localeCompare(b.name)
    );
    return needle ? rows.filter((row) => row.name.toLowerCase().includes(needle)) : rows;
  }, [weekBoard, query, sort]);

  const leaderRows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const source =
      leaderTab === "rts"
        ? weekBoard?.rts
        : leaderTab === "feedback"
          ? weekBoard?.feedback
          : leaderTab === "dsb"
            ? weekBoard?.dsb
            : leaderTab === "concessions"
              ? weekBoard?.concessions
              : leaderTab === "pod"
                ? weekBoard?.pod
                : leaderTab === "netradyne"
                  ? weekBoard?.netradyne
                  : [];
    const rows = source ?? [];
    return needle ? rows.filter((row) => row.name.toLowerCase().includes(needle)) : rows;
  }, [weekBoard, query, leaderTab]);

  const overall = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const rows = [...(weekBoard?.drivers ?? [])].sort(
      (a, b) => (a.score ?? 999) - (b.score ?? 999) || a.name.localeCompare(b.name)
    );
    return needle ? rows.filter((row) => row.name.toLowerCase().includes(needle)) : rows;
  }, [weekBoard, query]);

  async function handleWeekFilesSelected(event: React.ChangeEvent<HTMLInputElement>) {
    const list = event.target.files;
    event.target.value = "";
    if (!list?.length) return;

    setUploading(true);
    setError("");
    setImportNotice("");
    const { saved, failed } = await uploadPerformanceWeekBundle([...list], weekHint || null);
    if (saved.length) {
      setImportNotice(saved.join(" "));
      await load();
    }
    if (failed.length) {
      setError(failed.join(" "));
    }
    setUploading(false);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-navy">Performance</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Amazon weekly standing{tenantName ? ` for ${tenantName}` : ""}.
            {canManage
              ? " Upload Amazon’s weekly CSV bundle or sync the Chrome plugin."
              : " This is the latest week imported by your company."}
          </p>
          {canManage ? (
            <p className="mt-2 text-xs text-muted-foreground">
              Files: DSP Overview (drivers), Customer Feedback, Quality RTS, Delivery Concessions,
              Safety Dashboard, and the weekly POD export. Optional week hint: 2025-W51 or Week 51.
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canManage ? (
            <>
              <input
                value={weekHint}
                onChange={(e) => setWeekHint(e.target.value)}
                placeholder="Week hint (optional)"
                className="w-36 rounded-lg border border-border px-3 py-2 text-sm text-navy"
              />
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".csv,.xlsx,.pdf,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/pdf"
                className="hidden"
                onChange={(event) => void handleWeekFilesSelected(event)}
              />
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-lg border border-navy/20 bg-white px-3 py-2 text-sm font-semibold text-navy disabled:opacity-60"
              >
                <Upload className="h-4 w-4" />
                {uploading ? "Importing…" : "Upload weekly files"}
              </button>
            </>
          ) : null}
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
      </div>

      {error ? (
        <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {importNotice ? (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {importNotice}
        </p>
      ) : null}

      {canManage && board?.manualImports?.length ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {board.manualImports.map((item) => (
            <div key={item.id} className="rounded-xl border border-border bg-white p-3 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {item.title}
              </p>
              <p className="mt-1 line-clamp-3 text-sm text-navy">{item.status}</p>
              {item.importedAt ? (
                <p className="mt-1 text-xs text-muted-foreground">
                  Updated {formatAppDate(item.importedAt)}
                </p>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading performance…</p>
      ) : !selected ? (
        <div className="rounded-xl border border-dashed border-border bg-white p-8 text-center">
          <Award className="mx-auto h-8 w-8 text-orange" />
          <p className="mt-3 text-sm font-medium text-navy">No Amazon week imported yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {canManage
              ? "Upload Amazon’s weekly performance CSVs or sync the OLOG Chrome plugin while signed into Amazon."
              : "Your dispatcher has not imported a week yet."}
          </p>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground">
              {selected.weekLabel ?? "Latest import"}
              {selected.importedAt ? ` · Imported ${formatAppDate(selected.importedAt)}` : null}
            </p>
            {canManage && snapshots.length > 1 ? (
              <select
                value={selected.id}
                onChange={(event) => setSelectedId(event.target.value)}
                className="rounded-lg border border-border px-3 py-2 text-sm text-navy"
              >
                {snapshots.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.weekLabel ?? row.weekKey}
                  </option>
                ))}
              </select>
            ) : null}
          </div>

          {canManage ? (
            <div className="flex flex-wrap gap-2 border-b border-border pb-3">
              {TABS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={cn(
                    "rounded-full px-3 py-1.5 text-sm font-medium",
                    tab === item.id ? "bg-navy text-white" : "border border-border bg-white text-navy"
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>
          ) : null}

          {tab === "scorecard" || !canManage ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-border bg-white p-5 shadow-sm">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Overall standing
                    </p>
                    <p className="mt-2 text-4xl font-bold text-navy">{selected.overallScore ?? "—"}</p>
                    <span className={cn("mt-2 inline-flex rounded-full px-2.5 py-1 text-xs font-semibold", standingClass(selected.overallStanding))}>
                      {selected.overallStanding ?? "No data"}
                    </span>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Safety</p>
                      <span className={cn("mt-2 inline-flex rounded-full px-2.5 py-1 text-xs font-semibold", standingClass(selected.safetyStanding))}>
                        {selected.safetyStanding ?? "No data"}
                      </span>
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Quality</p>
                      <span className={cn("mt-2 inline-flex rounded-full px-2.5 py-1 text-xs font-semibold", standingClass(selected.qualityStanding))}>
                        {selected.qualityStanding ?? "No data"}
                      </span>
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Reliability</p>
                      <span className={cn("mt-2 inline-flex rounded-full px-2.5 py-1 text-xs font-semibold", standingClass(selected.reliabilityStanding))}>
                        {selected.reliabilityStanding ?? "No data"}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {focus.length > 0 ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                  <p className="text-sm font-semibold text-navy">Recommended focus areas this week</p>
                  <p className="mt-1 text-sm text-navy">
                    {focus.map((line, index) => `${index + 1}. ${line.label}`).join("   ")}
                  </p>
                </div>
              ) : null}

              <div className="grid gap-4 lg:grid-cols-2">
                <section className="rounded-xl border border-border bg-white p-4 shadow-sm">
                  <h3 className="text-sm font-semibold text-navy">
                    Safety & Compliance — {selected.safetyStanding ?? "No data"}
                  </h3>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    {SCORECARD_LINES.filter((line) => line.group === "Safety").map((line) => {
                      const metric = metrics.get(line.key);
                      return (
                        <MetricCard
                          key={line.key}
                          label={line.label}
                          score={metric?.score ?? null}
                          standing={metric?.standing ?? null}
                          unit={unitFor(line.key)}
                        />
                      );
                    })}
                  </div>
                </section>
                <section className="rounded-xl border border-border bg-white p-4 shadow-sm">
                  <h3 className="text-sm font-semibold text-navy">
                    Delivery Quality — {selected.qualityStanding ?? "No data"}
                  </h3>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    {SCORECARD_LINES.filter((line) => line.group === "Delivery").map((line) => {
                      const metric = metrics.get(line.key);
                      return (
                        <MetricCard
                          key={line.key}
                          label={line.label}
                          score={metric?.score ?? null}
                          standing={metric?.standing ?? null}
                          unit={unitFor(line.key)}
                        />
                      );
                    })}
                  </div>
                </section>
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                {(["tenured", "fleetExecution"] as const).map((key) => {
                  const line = SCORECARD_LINES.find((item) => item.key === key);
                  const metric = metrics.get(key);
                  return (
                    <section key={key} className="rounded-xl border border-border bg-white p-4 shadow-sm">
                      <h3 className="text-sm font-semibold text-navy">{line?.label ?? key}</h3>
                      <div className="mt-3">
                        <MetricCard
                          label={line?.label ?? key}
                          score={metric?.score ?? null}
                          standing={metric?.standing ?? "No Data"}
                          unit=""
                        />
                      </div>
                    </section>
                  );
                })}
              </div>
            </div>
          ) : null}

          {canManage && tab === "drivers" ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-border bg-white p-4 shadow-sm">
                <p className="text-sm font-semibold text-navy">Weekly performance review</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {weekBoard?.drivers.length
                    ? `${weekBoard.belowPlatinum} drivers have metrics below Platinum this week.`
                    : "No weekly driver scorecard file yet for this week."}
                </p>
                {weekBoard?.drivers.length ? (
                  <div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold">
                    <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-800">
                      {weekBoard.platinum} Platinum
                    </span>
                    <span className="rounded-full bg-sky-50 px-2.5 py-1 text-sky-800">{weekBoard.gold} Gold</span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-700">{weekBoard.silver} Silver</span>
                    <span className="rounded-full bg-amber-50 px-2.5 py-1 text-amber-800">{weekBoard.bronze} Bronze</span>
                  </div>
                ) : null}
              </div>
              <div className="flex flex-col gap-3 sm:flex-row">
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search drivers"
                  className="w-full max-w-sm rounded-lg border border-border px-3 py-2 text-sm"
                />
                <select
                  value={sort}
                  onChange={(event) => setSort(event.target.value === "name" ? "name" : "score")}
                  className="rounded-lg border border-border px-3 py-2 text-sm text-navy"
                >
                  <option value="score">Sort by Score</option>
                  <option value="name">Sort by Name</option>
                </select>
              </div>
              {drivers.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border bg-white p-8 text-center">
                  <p className="text-sm font-medium text-navy">No driver scores for this week</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {drivers.map((row) => (
                    <div
                      key={row.name}
                      className="flex flex-col gap-3 rounded-xl border border-border bg-white px-4 py-3 shadow-sm sm:flex-row sm:items-center sm:justify-between"
                    >
                      <p className="font-medium text-navy">{row.name}</p>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-lg font-bold text-navy">
                          {row.score ?? "—"}
                          <span className="ml-1 text-xs font-medium text-muted-foreground">Score</span>
                        </p>
                        <span className={cn("inline-flex rounded-full px-2.5 py-1 text-xs font-semibold", standingClass(row.standing))}>
                          {row.standing ?? "No data"}
                        </span>
                        {row.safetyStanding ? (
                          <span className={cn("inline-flex rounded-full px-2.5 py-1 text-xs font-semibold", standingClass(row.safetyStanding))}>
                            Safety: {row.safetyStanding}
                          </span>
                        ) : null}
                        {row.qualityStanding ? (
                          <span className={cn("inline-flex rounded-full px-2.5 py-1 text-xs font-semibold", standingClass(row.qualityStanding))}>
                            Quality: {row.qualityStanding}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : null}

          {canManage && tab === "leaderboard" ? (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {LEADER_TABS.map((item) => {
                  const count =
                    item.id === "overall"
                      ? weekBoard?.drivers.length ?? 0
                      : item.id === "rts"
                        ? weekBoard?.rts.length ?? 0
                        : item.id === "feedback"
                          ? weekBoard?.feedback.length ?? 0
                          : item.id === "dsb"
                            ? weekBoard?.dsb.length ?? 0
                            : item.id === "concessions"
                              ? weekBoard?.concessions.length ?? 0
                              : item.id === "pod"
                                ? weekBoard?.pod.length ?? 0
                                : weekBoard?.netradyne.length ?? 0;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setLeaderTab(item.id)}
                      className={cn(
                        "rounded-full px-3 py-1.5 text-sm font-medium",
                        leaderTab === item.id ? "bg-navy text-white" : "border border-border bg-white text-navy"
                      )}
                    >
                      {item.label} ({count})
                    </button>
                  );
                })}
              </div>
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search drivers"
                className="w-full max-w-sm rounded-lg border border-border px-3 py-2 text-sm"
              />
              {(leaderTab === "overall" ? overall : leaderRows).length === 0 ? (
                <div className="rounded-xl border border-dashed border-border bg-white p-8 text-center">
                  <p className="text-sm font-medium text-navy">
                    No {LEADER_TABS.find((item) => item.id === leaderTab)?.label} data for this period.
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    This list fills when the plugin saves that Amazon weekly file.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-border bg-white shadow-sm">
                  <table className="w-full min-w-[640px] text-left text-sm">
                    <thead className="border-b border-border bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                      <tr>
                        <th className="px-4 py-3 font-semibold">#</th>
                        <th className="px-4 py-3 font-semibold">Driver</th>
                        <th className="px-4 py-3 font-semibold">
                          {leaderTab === "overall"
                            ? "Score"
                            : leaderTab === "rts"
                              ? "DCR impacting"
                              : leaderTab === "pod"
                                ? "Rejects"
                                : leaderTab === "netradyne"
                                  ? "Events"
                                  : leaderTab === "feedback"
                                    ? "Complaints"
                                    : leaderTab === "dsb"
                                      ? "DSB count"
                                      : "Concessions"}
                        </th>
                        <th className="px-4 py-3 font-semibold">
                          {leaderTab === "overall" ? "Standing" : "Breakdown"}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {(leaderTab === "overall" ? overall : leaderRows).map((row, index) => (
                        <tr key={row.name}>
                          <td className="px-4 py-3 text-muted-foreground">{index + 1}</td>
                          <td className="px-4 py-3 font-medium text-navy">{row.name}</td>
                          <td className="px-4 py-3 text-navy">
                            {"count" in row ? row.count : row.score ?? "—"}
                          </td>
                          <td className="px-4 py-3 text-navy">
                            {"breakdown" in row ? row.breakdown : row.standing ?? "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : null}

          {canManage && tab === "coaching" ? (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setCoachingTab("log")}
                  className={cn(
                    "rounded-full px-3 py-1.5 text-sm font-medium",
                    coachingTab === "log" ? "bg-navy text-white" : "border border-border bg-white text-navy"
                  )}
                >
                  Coaching Log
                </button>
                <button
                  type="button"
                  onClick={() => setCoachingTab("impact")}
                  className={cn(
                    "rounded-full px-3 py-1.5 text-sm font-medium",
                    coachingTab === "impact" ? "bg-navy text-white" : "border border-border bg-white text-navy"
                  )}
                >
                  Coaching Impact
                </button>
              </div>
              {coachingTab === "log" ? (
                <div className="rounded-xl border border-dashed border-border bg-white p-8 text-center">
                  <p className="text-sm font-medium text-navy">No coaching records</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Amazon’s weekly files do not include a coaching log.
                  </p>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-border bg-white p-8 text-center">
                  <p className="text-sm font-medium text-navy">No coachings with a measurable before and after in this range yet.</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Coaching impact stays empty until coaching records exist.
                  </p>
                </div>
              )}
            </div>
          ) : null}

          {canOpenDvic ? (
            <div className="flex flex-wrap gap-3 text-sm font-medium">
              <Link href="/dashboard/dvic" className="text-orange">
                DVIC times
              </Link>
              <Link href="/dashboard/lunch" className="text-orange">
                Lunch breaks
              </Link>
              <Link href="/dashboard/load-out" className="text-orange">
                Load Out
              </Link>
              <Link href="/dashboard/routes" className="text-orange">
                Routes and vans
              </Link>
              <Link href="/dashboard/vans" className="text-orange">
                Vans and assets
              </Link>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
