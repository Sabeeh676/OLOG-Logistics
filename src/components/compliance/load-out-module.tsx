"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { ApiClientError } from "@/lib/api/client";
import type { LoadOutBoard } from "@/lib/amazon-imports/load-out-board";
import {
  detectLoadOutFileKind,
  isLoadOutSpreadsheet,
  uploadLoadOutFile,
  type LoadOutUploadKind,
} from "@/lib/amazon-imports/upload-load-out-files";
import { formatAppDate } from "@/lib/format/date";
import {
  type LoadOutSyncJobId,
  pingOlogExtension,
  syncLoadOutJob,
} from "@/lib/extension/load-out-sync-client";
import { cn } from "@/lib/utils";

function dash(value: string | number | null | undefined): string {
  if (value == null || value === "") return "—";
  return String(value);
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function dayLabel(value: string | null): string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return "Today";
  const [year, month, day] = value.split("-").map(Number);
  const weekday = WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
  return `${weekday}, ${MONTHS[month - 1]} ${day}`;
}

type Tab = "board" | "timecard";

export function LoadOutModule({
  tenantName,
  initialBoard,
}: {
  tenantName: string | null;
  initialBoard: LoadOutBoard;
}) {
  const router = useRouter();
  const routesInputRef = useRef<HTMLInputElement>(null);
  const itinerariesInputRef = useRef<HTMLInputElement>(null);
  const timecardInputRef = useRef<HTMLInputElement>(null);
  const autoInputRef = useRef<HTMLInputElement>(null);
  const syncWrapRef = useRef<HTMLDivElement>(null);
  const importWrapRef = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<Tab>("board");
  const [query, setQuery] = useState("");
  const [wave, setWave] = useState("all");
  const [syncOpen, setSyncOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [syncAlign, setSyncAlign] = useState<"left" | "right">("left");
  const [importAlign, setImportAlign] = useState<"left" | "right">("left");
  const [uploading, setUploading] = useState<LoadOutUploadKind | null>(null);
  const [syncingJob, setSyncingJob] = useState<LoadOutSyncJobId | null>(null);
  const [extensionReady, setExtensionReady] = useState<boolean | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const board = initialBoard;

  useEffect(() => {
    void pingOlogExtension().then(setExtensionReady);
  }, []);

  function menuAlign(ref: { current: HTMLDivElement | null }, width: number): "left" | "right" {
    if (!ref.current) return "left";
    const rect = ref.current.getBoundingClientRect();
    return rect.left + width > window.innerWidth - 16 ? "right" : "left";
  }

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return board.rows.filter((row) => {
      if (wave === "No route" && row.route) return false;
      if (wave !== "all" && wave !== "No route" && row.wave !== wave) return false;
      if (!needle) return true;
      return [row.driver, row.route, row.serviceType, row.progress, row.wave, row.role, row.van]
        .join(" ")
        .toLowerCase()
        .includes(needle);
    });
  }, [board.rows, query, wave]);

  function clearFileInputs() {
    if (routesInputRef.current) routesInputRef.current.value = "";
    if (itinerariesInputRef.current) itinerariesInputRef.current.value = "";
    if (timecardInputRef.current) timecardInputRef.current.value = "";
    if (autoInputRef.current) autoInputRef.current.value = "";
  }

  async function uploadFile(kind: LoadOutUploadKind, file: File) {
    if (!isLoadOutSpreadsheet(file)) {
      setError("Upload Amazon Load Out exports as .xlsx or .csv.");
      return;
    }

    setUploading(kind);
    setError("");
    setNotice("");
    try {
      const saved = await uploadLoadOutFile(kind, file);
      setNotice(saved.summary || "Import saved.");
      router.refresh();
    } catch (err) {
      let message = err instanceof Error ? err.message : "Could not import that file.";
      if (err instanceof ApiClientError && typeof err.message === "string") {
        message = err.message;
      }
      setError(message);
    } finally {
      setUploading(null);
      clearFileInputs();
    }
  }

  async function uploadAutoDetected(file: File) {
    const kind = detectLoadOutFileKind(file);
    if (!kind) {
      setError(
        "Could not tell routes from itineraries from the file name. Use Import → Routes, Itineraries, or Timecard, or rename the file (e.g. Routes_export.xlsx, Itineraries_export.xlsx)."
      );
      clearFileInputs();
      return;
    }
    await uploadFile(kind, file);
  }

  async function runSyncJob(jobId: LoadOutSyncJobId) {
    setSyncOpen(false);
    setError("");
    setNotice("");
    setSyncingJob(jobId);
    const ready = extensionReady ?? (await pingOlogExtension());
    setExtensionReady(ready);
    if (!ready) {
      setSyncingJob(null);
      setError("Load the OLOG Amazon plugin in Chrome, sign in, and keep Amazon open.");
      return;
    }
    const result = await syncLoadOutJob(jobId);
    setSyncingJob(null);
    if (!result.ok) {
      setError(result.error || "Amazon sync did not finish.");
      return;
    }
    setNotice(result.line || "Sync finished.");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-navy">Load Out</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Today — {dayLabel(board.date)}
            {tenantName ? ` · ${tenantName}` : ""}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">
            Manual import: today&apos;s routes and itineraries from Amazon Operations, plus an optional
            timecard spreadsheet for punch times.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div ref={syncWrapRef} className="relative">
            <button
              type="button"
              disabled={syncingJob != null}
              onClick={() => {
                setImportOpen(false);
                setSyncOpen((open) => {
                  if (!open) setSyncAlign(menuAlign(syncWrapRef, 256));
                  return !open;
                });
              }}
              className="rounded-lg bg-navy px-3 py-2 text-sm font-medium text-white disabled:opacity-60"
            >
              {syncingJob ? "Syncing…" : "Sync"}
            </button>
            {syncOpen ? (
              <div
                className={cn(
                  "absolute z-50 mt-2 w-64 rounded-xl border border-border bg-white py-1 shadow-lg",
                  syncAlign === "right" ? "right-0" : "left-0"
                )}
              >
                {board.jobs.map((job) => (
                  <button
                    key={job.id}
                    type="button"
                    disabled={syncingJob != null}
                    onClick={() => void runSyncJob(job.id)}
                    className="w-full px-3 py-2 text-left hover:bg-slate-50 disabled:opacity-60"
                  >
                    <p className="text-sm font-semibold text-navy">{job.title}</p>
                    <p className="text-xs text-muted-foreground">{job.hint}</p>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
          <div ref={importWrapRef} className="relative">
            <button
              type="button"
              disabled={uploading != null || syncingJob != null}
              onClick={() => {
                setSyncOpen(false);
                setImportOpen((open) => {
                  if (!open) setImportAlign(menuAlign(importWrapRef, 280));
                  return !open;
                });
              }}
              className="rounded-lg border border-border bg-white px-3 py-2 text-sm font-medium text-navy disabled:opacity-60"
            >
              {uploading ? "Importing…" : "Import"}
            </button>
            {importOpen ? (
              <div
                className={cn(
                  "absolute z-50 mt-2 w-72 rounded-xl border border-border bg-white py-1 shadow-lg",
                  importAlign === "right" ? "right-0" : "left-0"
                )}
              >
                <button
                  type="button"
                  className="w-full px-3 py-2 text-left hover:bg-slate-50"
                  onClick={() => {
                    setImportOpen(false);
                    routesInputRef.current?.click();
                  }}
                >
                  <p className="text-sm font-semibold text-navy">Routes</p>
                  <p className="text-xs text-muted-foreground">Today&apos;s routes (.xlsx from DV Routes)</p>
                </button>
                <button
                  type="button"
                  className="w-full px-3 py-2 text-left hover:bg-slate-50"
                  onClick={() => {
                    setImportOpen(false);
                    itinerariesInputRef.current?.click();
                  }}
                >
                  <p className="text-sm font-semibold text-navy">Itineraries</p>
                  <p className="text-xs text-muted-foreground">Last stop, stops/hr, return time</p>
                </button>
                <button
                  type="button"
                  className="w-full px-3 py-2 text-left hover:bg-slate-50"
                  onClick={() => {
                    setImportOpen(false);
                    timecardInputRef.current?.click();
                  }}
                >
                  <p className="text-sm font-semibold text-navy">Timecard</p>
                  <p className="text-xs text-muted-foreground">Punch times → Time In / Out</p>
                </button>
                <div className="my-1 border-t border-border" />
                <button
                  type="button"
                  className="w-full px-3 py-2 text-left hover:bg-slate-50"
                  onClick={() => {
                    setImportOpen(false);
                    autoInputRef.current?.click();
                  }}
                >
                  <p className="text-sm font-semibold text-navy">Auto-detect file</p>
                  <p className="text-xs text-muted-foreground">Routes_export / Itineraries_export names</p>
                </button>
              </div>
            ) : null}
          </div>
          <input
            ref={routesInputRef}
            type="file"
            accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void uploadFile("routes", file);
            }}
          />
          <input
            ref={itinerariesInputRef}
            type="file"
            accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void uploadFile("itineraries", file);
            }}
          />
          <input
            ref={timecardInputRef}
            type="file"
            accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void uploadFile("timecard", file);
            }}
          />
          <input
            ref={autoInputRef}
            type="file"
            accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void uploadAutoDetected(file);
            }}
          />
        </div>
      </div>

      {error ? (
        <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {notice}
        </p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-3">
        {board.manualImports.map((item) => (
          <div
            key={item.id}
            className="rounded-xl border border-border bg-white p-3 shadow-sm"
          >
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {item.title}
            </p>
            <p className="mt-1 text-sm text-navy">{item.status}</p>
            {item.importedAt ? (
              <p className="mt-1 text-xs text-muted-foreground">
                Updated {formatAppDate(item.importedAt)}
              </p>
            ) : null}
          </div>
        ))}
      </div>

      {board.banners.length > 0 ? (
        <div className="space-y-2">
          {board.banners.map((banner) => (
            <p
              key={banner.text}
              className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900"
            >
              {banner.text}
            </p>
          ))}
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {(["board", "timecard"] as const).map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setTab(item)}
            className={cn(
              "rounded-full px-3 py-1.5 text-sm font-medium",
              tab === item ? "bg-navy text-white" : "border border-border bg-white text-navy"
            )}
          >
            {item === "board" ? "Board" : "Timecard"}
          </button>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-5">
        {[
          ["On route", board.onRoute],
          ["Wave 1", board.wave1],
          ["Wave 2", board.wave2],
          ["No route", board.noRoute],
          ["Scheduled, not on board", board.scheduledNotOnBoard],
        ].map(([label, value]) => (
          <div key={String(label)} className="rounded-xl border border-border bg-white p-4 shadow-sm">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
            <p className="mt-1 text-3xl font-bold text-navy">{value}</p>
          </div>
        ))}
      </div>

      {board.missing.length > 0 ? (
        <section className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-navy">
                Scheduled — not on board ({board.missing.length})
              </h3>
              <p className="mt-1 text-xs text-muted-foreground">not in today&apos;s import yet.</p>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {board.missing.map((row) => (
              <span
                key={`${row.name}-${row.timeIn}`}
                className="rounded-full border border-amber-300 bg-white px-3 py-1.5 text-xs text-navy"
              >
                {row.name}
                {row.wave ? ` · ${row.wave}` : ""}
                {row.timeIn ? ` · ${row.timeIn}` : ""}
              </span>
            ))}
          </div>
        </section>
      ) : null}

      <section className="rounded-xl border border-border bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-navy">{tab === "board" ? "Board" : "Timecard"}</h3>
          <div className="flex flex-wrap gap-2">
            <select
              value={wave}
              onChange={(event) => setWave(event.target.value)}
              className="rounded-lg border border-border px-3 py-2 text-sm"
            >
              <option value="all">All Waves</option>
              <option value="Wave 1">Wave 1</option>
              <option value="Wave 2">Wave 2</option>
              <option value="No route">No route</option>
            </select>
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search driver or route"
              className="rounded-lg border border-border px-3 py-2 text-sm"
            />
          </div>
        </div>
        {rows.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">
            {board.rows.length === 0
              ? "Import today's Amazon routes file to fill this board."
              : "No routes match that search."}
          </p>
        ) : tab === "timecard" ? (
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-2 py-2">Driver</th>
                  <th className="px-2 py-2">Wave</th>
                  <th className="px-2 py-2">Time in</th>
                  <th className="px-2 py-2">Time out</th>
                  <th className="px-2 py-2">Last stop</th>
                  <th className="px-2 py-2">Return time</th>
                  <th className="px-2 py-2">Meal break</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={`${row.route}-${row.driver}`} className="border-t border-border">
                    <td className="px-2 py-2 text-navy">{row.driver}</td>
                    <td className="px-2 py-2">{dash(row.wave)}</td>
                    <td className="px-2 py-2">{dash(row.timeIn)}</td>
                    <td className="px-2 py-2">{dash(row.timeOut)}</td>
                    <td className="px-2 py-2">{dash(row.lastStop)}</td>
                    <td className="px-2 py-2">{dash(row.returnTime)}</td>
                    <td className="px-2 py-2">{dash(row.mealGapLabel)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-2 py-2">Driver</th>
                  <th className="px-2 py-2">Route</th>
                  <th className="px-2 py-2">Role</th>
                  <th className="px-2 py-2">Wave</th>
                  <th className="px-2 py-2">Time in</th>
                  <th className="px-2 py-2">Time out</th>
                  <th className="px-2 py-2">Stops</th>
                  <th className="px-2 py-2">Packages</th>
                  <th className="px-2 py-2">Last stop</th>
                  <th className="px-2 py-2">Stops/Hr</th>
                  <th className="px-2 py-2">Return time</th>
                  <th className="px-2 py-2">Van type</th>
                  <th className="px-2 py-2">Van #</th>
                  <th className="px-2 py-2">DVIC</th>
                  <th className="px-2 py-2">Meal break</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={`${row.route}-${row.driver}`} className="border-t border-border">
                    <td className="px-2 py-2 text-navy">{row.driver}</td>
                    <td className="px-2 py-2">{row.route}</td>
                    <td className="px-2 py-2">{dash(row.role)}</td>
                    <td className="px-2 py-2">{dash(row.wave)}</td>
                    <td className="px-2 py-2">{dash(row.timeIn)}</td>
                    <td className="px-2 py-2">{dash(row.timeOut)}</td>
                    <td className="px-2 py-2">{dash(row.stops)}</td>
                    <td className="px-2 py-2">{dash(row.packages)}</td>
                    <td className="px-2 py-2">{dash(row.lastStop)}</td>
                    <td className="px-2 py-2">
                      {row.stopsPerHour == null ? "—" : `${row.stopsPerHour} / hr`}
                    </td>
                    <td className="px-2 py-2">{dash(row.returnTime)}</td>
                    <td className="px-2 py-2">{dash(row.vanType)}</td>
                    <td className="px-2 py-2">{dash(row.van)}</td>
                    <td className="px-2 py-2">{dash(row.dvicLabel)}</td>
                    <td className="px-2 py-2">
                      {row.mealGapLabel
                        ? `${row.mealGapLabel}${row.amazonMealLabel ? ` · Amazon ${row.amazonMealLabel}` : ""}`
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
