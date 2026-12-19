"use client";

import { ClipboardCheck, RefreshCw, Upload } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { apiClient } from "@/lib/api/client";
import { buildDvicTimeRows } from "@/lib/amazon-imports/dvic";
import type { AmazonImportItem } from "@/lib/amazon-imports/read";
import { formatAppDate } from "@/lib/format/date";
import { cn } from "@/lib/utils";

type DvicCapture = {
  id: string;
  summary: string;
  items: AmazonImportItem[];
  importedAt: string;
  importedByName: string | null;
};

function formatInspectionDate(value: string | null): string {
  if (!value) return "—";
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return formatAppDate(value);
  return formatAppDate(new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
}

type DvicTimesModuleProps = {
  tenantName: string | null;
  initialCaptures: DvicCapture[];
};

export function DvicTimesModule({ tenantName, initialCaptures }: DvicTimesModuleProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [captures, setCaptures] = useState(initialCaptures);
  const [selectedId, setSelectedId] = useState<string | null>(initialCaptures[0]?.id ?? null);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  async function uploadFile(file: File) {
    setUploading(true);
    setError("");
    try {
      const form = new FormData();
      form.set("file", file);
      const saved = await apiClient<DvicCapture>("/api/v1/amazon-imports/dvic-file", {
        method: "POST",
        body: form,
      });
      setCaptures((current) => [saved, ...current.filter((row) => row.id !== saved.id)].slice(0, 8));
      setSelectedId(saved.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not upload the DVIC file.");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function refresh() {
    setLoading(true);
    setError("");
    try {
      const data = await apiClient<{ imports: DvicCapture[] }>(
        "/api/v1/amazon-imports?kind=dvic",
        { cache: "no-store" }
      );
      setCaptures(data.imports);
      setSelectedId(data.imports[0]?.id ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load DVIC times.");
    } finally {
      setLoading(false);
    }
  }

  const selected = captures.find((row) => row.id === selectedId) ?? null;
  const rows = useMemo(
    () => (selected ? buildDvicTimeRows(selected.items) : []),
    [selected]
  );
  const rushedCount = rows.filter((row) => row.rushed).length;
  const preCount = rows.filter((row) => /pre/i.test(row.trip)).length;
  const postCount = rows.filter((row) => /post/i.test(row.trip)).length;
  const showPeople = rows.some((row) => row.driver || row.date || row.van);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-navy">DVIC times</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Amazon inspection times{tenantName ? ` for ${tenantName}` : ""}. A cargo van under 90
            seconds, or a larger truck under 5 minutes, is marked rushed.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void uploadFile(file);
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-navy/20 bg-white px-4 py-2.5 text-sm font-semibold text-navy transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange focus-visible:ring-offset-2 disabled:opacity-60"
          >
            <Upload className="h-4 w-4" />
            {uploading ? "Uploading…" : "Upload DVIC file"}
          </button>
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
      </div>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      {!selected ? (
        <div className="rounded-xl border border-dashed border-border bg-white p-8 text-center">
          <ClipboardCheck className="mx-auto h-8 w-8 text-orange" />
          <p className="mt-3 text-sm font-medium text-navy">No DVIC file yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Sync Amazon, or download the DVIC spreadsheet and use Upload DVIC file.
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
                {preCount} pre-trip · {postCount} post-trip.{" "}
                {rushedCount === 0
                  ? "No rushed inspections in this import."
                  : `${rushedCount} rushed inspection${rushedCount === 1 ? "" : "s"}.`}
              </p>
            ) : null}
          </div>

          {rows.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-white p-8 text-center">
              <p className="text-sm font-medium text-navy">Times were not readable yet</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Upload the DVIC spreadsheet Amazon downloaded to your computer.
              </p>
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-border bg-white shadow-sm">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    {showPeople ? <th className="px-4 py-3 font-semibold">Driver</th> : null}
                    {showPeople ? <th className="px-4 py-3 font-semibold">Date</th> : null}
                    {showPeople ? <th className="px-4 py-3 font-semibold">Van</th> : null}
                    <th className="px-4 py-3 font-semibold">Inspection</th>
                    <th className="px-4 py-3 font-semibold">Time</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rows.map((row, index) => (
                    <tr key={`${row.driver ?? ""}-${row.date ?? ""}-${row.trip}-${index}`}>
                      {showPeople ? (
                        <td className="px-4 py-3 font-medium text-navy">{row.driver || "—"}</td>
                      ) : null}
                      {showPeople ? (
                        <td className="px-4 py-3 text-navy">{formatInspectionDate(row.date)}</td>
                      ) : null}
                      {showPeople ? (
                        <td className="px-4 py-3 text-navy">{row.van || "—"}</td>
                      ) : null}
                      <td className="px-4 py-3 font-medium text-navy">{row.trip}</td>
                      <td className="px-4 py-3 text-navy">{row.durationLabel}</td>
                      <td className="px-4 py-3">
                        <span
                          className={cn(
                            "inline-flex rounded-full px-2.5 py-1 text-xs font-semibold",
                            row.rushed
                              ? "bg-red-50 text-red-800"
                              : row.seconds == null
                                ? "bg-slate-100 text-slate-700"
                                : "bg-emerald-50 text-emerald-800"
                          )}
                        >
                          {row.rushed ? "Rushed" : row.seconds == null ? "Check time" : "OK"}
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
