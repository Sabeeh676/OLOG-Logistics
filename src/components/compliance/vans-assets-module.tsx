"use client";

import { Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { AmazonPluginSync } from "@/components/compliance/amazon-plugin-sync";
import { formatAppDate } from "@/lib/format/date";
import {
  isAmazonFleetRosterFile,
  uploadAmazonFleetRoster,
} from "@/lib/amazon-imports/upload-fleet-roster";
import type { VansBoard } from "@/lib/amazon-imports/vans-board";
import { ApiClientError } from "@/lib/api/client";
import { cn } from "@/lib/utils";

type Tab = "dashboard" | "vehicles" | "checklist";

const TABS: Array<{ id: Tab; label: string }> = [
  { id: "dashboard", label: "Dashboard" },
  { id: "vehicles", label: "Vehicles" },
  { id: "checklist", label: "Checklist" },
];

function percent(count: number, total: number): string {
  if (total <= 0) return "0%";
  return `${Math.round((count / total) * 100)}%`;
}

function weekLabel(weekStart: string, weekNo: number): string {
  const start = new Date(`${weekStart}T12:00:00Z`);
  const end = new Date(start);
  end.setUTCDate(start.getUTCDate() + 6);
  const fmt = (value: Date) =>
    value.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  return `Week ${weekNo} · ${fmt(start)} – ${fmt(end)}`;
}

export function VansAssetsModule({
  tenantName,
  initialBoard,
  canUpload = false,
}: {
  tenantName: string | null;
  initialBoard: VansBoard;
  canUpload?: boolean;
}) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<Tab>("dashboard");
  const [query, setQuery] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadNotice, setUploadNotice] = useState("");
  const [uploadError, setUploadError] = useState("");
  const board = initialBoard;
  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return board.rows;
    return board.rows.filter((row) => {
      const type = row.type.toLowerCase();
      if (needle === "large") return type === "large";
      if (needle === "x-large" || needle === "xlarge") return type === "x-large";
      return [row.van, row.type, row.plate, row.makeModel, row.status, row.registration]
        .join(" ")
        .toLowerCase()
        .includes(needle);
    });
  }, [board.rows, query]);

  async function handleFleetFile(file: File) {
    if (!isAmazonFleetRosterFile(file)) {
      setUploadError("Choose Amazon VehiclesData (.xlsx) or the fleet roster CSV export.");
      return;
    }
    setUploading(true);
    setUploadError("");
    setUploadNotice("");
    try {
      const saved = await uploadAmazonFleetRoster(file);
      setUploadNotice(saved.summary || "Van roster imported.");
      router.refresh();
    } catch (err) {
      let message = err instanceof Error ? err.message : "Could not import the van roster.";
      if (err instanceof ApiClientError && typeof err.message === "string") {
        message = err.message;
      }
      setUploadError(message);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-navy">Vans and assets</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            The Amazon van roster{tenantName ? ` for ${tenantName}` : ""}. Sync the Chrome plugin or
            upload VehiclesData manually.
          </p>
          {board.importedAt ? (
            <p className="mt-2 text-sm text-navy">
              Saved {formatAppDate(board.importedAt)}. {board.summary}
            </p>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">No Amazon van roster yet.</p>
          )}
        </div>
        {canUpload ? (
          <div className="flex shrink-0 flex-col items-stretch gap-2 sm:items-end">
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleFleetFile(file);
              }}
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-navy/20 bg-white px-4 py-2.5 text-sm font-semibold text-navy disabled:opacity-60"
            >
              <Upload className="h-4 w-4" />
              {uploading ? "Importing…" : "Upload VehiclesData"}
            </button>
          </div>
        ) : null}
      </div>
      {uploadError ? (
        <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {uploadError}
        </p>
      ) : null}
      {uploadNotice ? (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {uploadNotice}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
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
            {item.id !== "checklist" ? ` ${board.total}` : ""}
          </button>
        ))}
      </div>

      {tab === "dashboard" ? (
        <div className="space-y-4">
          <section className="rounded-xl border border-border bg-white p-4 shadow-sm">
            <h3 className="text-sm font-semibold text-navy">Weekly EFR (Amazon fleet payment)</h3>
            {board.efr ? (
              <>
                <p className="mt-1 text-sm text-muted-foreground">
                  {weekLabel(board.efr.weekStart, board.efr.weekNo)}
                  {board.efrImportedAt ? ` · saved ${formatAppDate(board.efrImportedAt)}` : ""}
                </p>
                <div className="mt-4 grid gap-3 sm:grid-cols-4">
                  {[
                    ["EFR", board.efr.efr],
                    ["Base", board.efr.base],
                    ["Allowance", board.efr.allowance],
                    ["Supplemental", board.efr.supplemental],
                  ].map(([label, value]) => (
                    <div key={String(label)} className="rounded-lg bg-muted/40 p-3">
                      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
                      <p className="mt-1 text-2xl font-bold text-navy">{value ?? "—"}</p>
                    </div>
                  ))}
                </div>
                <p className="mt-3 text-sm text-muted-foreground">
                  Weekly max branded vehicles {board.efr.weeklyMaxBranded ?? "—"} · Planned vehicles{" "}
                  {board.efr.plannedVehicles ?? "—"} · Operable branded vehicles{" "}
                  {board.efr.operableBranded ?? "—"} · Max weekly executed routes{" "}
                  {board.efr.maxWeeklyRoutes ?? "—"} · Eligible for EFR {board.efr.eligibleForEfr ?? "—"} ·
                  EFR shown in Amazon {board.efr.efrReported ?? "—"}
                </p>
              </>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">
                Weekly EFR has not been saved yet. Sync again after the plugin reads the Amazon fleet
                dashboard.
              </p>
            )}
          </section>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-border bg-white p-4 shadow-sm">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Total vans</p>
              <p className="mt-1 text-3xl font-bold text-navy">{board.total}</p>
            </div>
            <div className="rounded-xl border border-border bg-white p-4 shadow-sm">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Active</p>
              <p className="mt-1 text-3xl font-bold text-navy">{board.active}</p>
            </div>
            <div className="rounded-xl border border-border bg-white p-4 shadow-sm">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Grounded</p>
              <p className="mt-1 text-3xl font-bold text-navy">{board.grounded}</p>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <section className="rounded-xl border border-border bg-white p-4 shadow-sm">
              <h3 className="text-sm font-semibold text-navy">Vans by type</h3>
              <ul className="mt-3 space-y-2">
                {board.byType.map((row) => (
                  <li key={row.label}>
                    <div className="flex justify-between text-sm text-navy">
                      <span>{row.label}</span>
                      <span>
                        {row.count} · {percent(row.count, board.total)}
                      </span>
                    </div>
                    <div className="mt-1 h-2 rounded-full bg-muted">
                      <div
                        className="h-2 rounded-full bg-orange"
                        style={{ width: percent(row.count, board.total) }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </section>
            <section className="rounded-xl border border-border bg-white p-4 shadow-sm">
              <h3 className="text-sm font-semibold text-navy">Vans by ownership</h3>
              <ul className="mt-3 space-y-2">
                {board.byOwnership.map((row) => (
                  <li key={row.label}>
                    <div className="flex justify-between text-sm text-navy">
                      <span>{row.label}</span>
                      <span>
                        {row.count} · {percent(row.count, board.total)}
                      </span>
                    </div>
                    <div className="mt-1 h-2 rounded-full bg-muted">
                      <div
                        className="h-2 rounded-full bg-navy"
                        style={{ width: percent(row.count, board.total) }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      ) : null}

      {tab === "vehicles" ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-4">
            {[
              ["Total", board.total],
              ["Active", board.active],
              ["Grounded", board.grounded],
              ["Reg. alerts", board.registrationAlerts],
            ].map(([label, value]) => (
              <div key={String(label)} className="rounded-xl border border-border bg-white p-4 shadow-sm">
                <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
                <p className="mt-1 text-2xl font-bold text-navy">{value}</p>
              </div>
            ))}
          </div>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search vans"
            className="w-full max-w-sm rounded-lg border border-border px-3 py-2 text-sm"
          />
          <div className="overflow-x-auto rounded-xl border border-border bg-white shadow-sm">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-border bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-semibold">Van</th>
                  <th className="px-4 py-3 font-semibold">Type</th>
                  <th className="px-4 py-3 font-semibold">Plate</th>
                  <th className="px-4 py-3 font-semibold">Make / model</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Reg.</th>
                  <th className="px-4 py-3 font-semibold">OLOG</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((row) => (
                  <tr key={row.vin}>
                    <td className="px-4 py-3 font-medium text-navy">{row.van}</td>
                    <td className="px-4 py-3 text-navy">{row.type}</td>
                    <td className="px-4 py-3 text-navy">{row.plate}</td>
                    <td className="px-4 py-3 text-navy">{row.makeModel}</td>
                    <td className="px-4 py-3">
                      <span
                        className={cn(
                          "inline-flex rounded-full px-2.5 py-1 text-xs font-semibold",
                          row.status === "Grounded"
                            ? "bg-amber-50 text-amber-800"
                            : "bg-emerald-50 text-emerald-800"
                        )}
                      >
                        {row.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={row.registrationAlert ? "font-semibold text-orange" : "text-navy"}>
                        {row.registration}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-navy">{row.matched ? row.unitNumber : "Not in fleet"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {tab === "checklist" ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-border bg-white p-4 shadow-sm">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Pre-shift complete</p>
              <p className="mt-1 text-2xl font-bold text-navy">{board.preShiftComplete}%</p>
            </div>
            <div className="rounded-xl border border-border bg-white p-4 shadow-sm">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Post-shift complete</p>
              <p className="mt-1 text-2xl font-bold text-navy">{board.postShiftComplete}%</p>
            </div>
            <div className="rounded-xl border border-border bg-white p-4 shadow-sm">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Vans inspected</p>
              <p className="mt-1 text-2xl font-bold text-navy">{board.vansInspected}</p>
            </div>
          </div>
          {board.checklistDays.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-white p-8 text-center">
              <p className="text-sm font-medium text-navy">No inspection times yet</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Sync DVIC times to fill this checklist from Amazon.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border bg-white shadow-sm">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="border-b border-border bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Van</th>
                    {board.checklistDays.map((day) => (
                      <th key={day.date} className="px-4 py-3 font-semibold">
                        {day.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {board.checklist.map((row) => (
                    <tr key={row.van}>
                      <td className="px-4 py-3 font-medium text-navy">{row.van}</td>
                      {row.days.map((day) => (
                        <td key={day.date} className="px-4 py-3 text-navy">
                          {day.pre || day.post ? `${day.pre ? "Pre" : ""}${day.pre && day.post ? " · " : ""}${day.post ? "Post" : ""}` : "—"}
                        </td>
                      ))}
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
