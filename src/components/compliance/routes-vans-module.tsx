"use client";

import { RefreshCw, Truck, Upload } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { formatRouteDate } from "@/components/scheduling/amazon-route-demand";
import { apiClient } from "@/lib/api/client";
import { useHydrated } from "@/hooks/use-hydrated";
import type { AmazonOperationsSnapshot } from "@/lib/amazon-imports/operations";
import type { InvoiceReconSummary } from "@/lib/amazon-imports/invoice-recon-types";
import {
  amazonWeekOfSunday,
  defaultReconSunday,
} from "@/lib/amazon-imports/invoice-recon-dates";
import { SLOT_LABELS } from "@/lib/amazon-imports/invoice-recon-types";
import {
  mapFilesToReconSlots,
  uploadInvoiceReconBundle,
} from "@/lib/amazon-imports/upload-invoice-recon";
import { calendarDateKey } from "@/lib/amazon-imports/operations";
import { formatAppDate } from "@/lib/format/date";
import { cn } from "@/lib/utils";

type RoutesVansModuleProps = {
  tenantName: string | null;
  initialOperations: AmazonOperationsSnapshot;
  initialInvoiceRecon?: InvoiceReconSummary | null;
  canUpload?: boolean;
  defaultStationCode?: string;
};

const RECON_SLOT_ORDER = ["wst", "capacity", "revenue", "fantastic"] as const;

export function RoutesVansModule({
  tenantName,
  initialOperations,
  initialInvoiceRecon = null,
  canUpload = false,
  defaultStationCode = "",
}: RoutesVansModuleProps) {
  const [operations, setOperations] = useState(initialOperations);
  const [invoiceRecon, setInvoiceRecon] = useState(initialInvoiceRecon);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [reconNotice, setReconNotice] = useState("");
  const [reconError, setReconError] = useState("");
  const [reconUploading, setReconUploading] = useState(false);
  const [stationCode, setStationCode] = useState(defaultStationCode);
  const [reconSunday, setReconSunday] = useState(defaultReconSunday());
  const bundleInputRef = useRef<HTMLInputElement>(null);
  const slotInputRefs = useRef<Partial<Record<(typeof RECON_SLOT_ORDER)[number], HTMLInputElement>>>(
    {}
  );
  const hydrated = useHydrated();
  const weekPreview = useMemo(
    () => amazonWeekOfSunday(reconSunday)?.label ?? "",
    [reconSunday]
  );
  const todayKey = hydrated ? calendarDateKey(new Date()) : null;

  async function refresh() {
    setLoading(true);
    setError("");
    try {
      const [data, recon] = await Promise.all([
        apiClient<AmazonOperationsSnapshot>("/api/v1/amazon-imports/operations"),
        apiClient<InvoiceReconSummary | null>("/api/v1/amazon-imports/invoice-recon"),
      ]);
      setOperations(data);
      setInvoiceRecon(recon);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load routes and vans.");
    } finally {
      setLoading(false);
    }
  }

  async function submitRecon(files: Partial<Record<(typeof RECON_SLOT_ORDER)[number], File>>) {
    setReconUploading(true);
    setReconError("");
    setReconNotice("");
    try {
      const { summary } = await uploadInvoiceReconBundle({
        sunday: reconSunday,
        stationCode,
        files,
      });
      setReconNotice(summary);
      const recon = await apiClient<InvoiceReconSummary | null>(
        "/api/v1/amazon-imports/invoice-recon"
      );
      setInvoiceRecon(recon);
    } catch (err) {
      setReconError(err instanceof Error ? err.message : "Invoice recon upload failed.");
    } finally {
      setReconUploading(false);
      if (bundleInputRef.current) bundleInputRef.current.value = "";
      for (const slot of RECON_SLOT_ORDER) {
        const input = slotInputRefs.current[slot];
        if (input) input.value = "";
      }
    }
  }

  function handleBundleSelected(event: React.ChangeEvent<HTMLInputElement>) {
    const list = event.target.files;
    if (!list?.length) return;
    void submitRecon(mapFilesToReconSlots([...list]));
  }

  const routes = operations.routes;
  const vans = operations.vans;
  const unmatched = vans?.rows.filter((row) => !row.matched).length ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-navy">Routes and vans</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Amazon route counts and the van list{tenantName ? ` for ${tenantName}` : ""}. Vans
            are matched to the OLOG fleet by VIN.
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

      {!routes ? (
        <div className="rounded-xl border border-dashed border-border bg-white p-8 text-center">
          <Truck className="mx-auto h-8 w-8 text-orange" />
          <p className="mt-3 text-sm font-medium text-navy">No routes import yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Open the Amazon capacity page, then import it with the OLOG Chrome plugin.
          </p>
        </div>
      ) : (
        <section className="space-y-3">
          <div className="rounded-xl border border-border bg-white p-4 shadow-sm">
            <p className="text-sm font-medium text-navy">
              Imported {formatAppDate(routes.importedAt)}
              {routes.importedByName ? ` by ${routes.importedByName}` : ""}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">{routes.summary}</p>
            {routes.laterRoutesNote ? (
              <p className="mt-2 text-sm text-navy">{routes.laterRoutesNote}</p>
            ) : null}
            {routes.authorizedVans != null ? (
              <p className="mt-2 text-sm text-navy">{routes.authorizedVans} authorized vans</p>
            ) : null}
          </div>

          {routes.days.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-white p-8 text-center">
              <p className="text-sm font-medium text-navy">Daily counts were not readable yet</p>
              <p className="mt-1 text-sm text-muted-foreground">
                The page was saved. Import it again after the route table is on screen.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border bg-white shadow-sm">
              <table className="w-full min-w-[520px] text-left text-sm">
                <thead className="border-b border-border bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Day</th>
                    <th className="px-4 py-3 font-semibold">Date</th>
                    <th className="px-4 py-3 font-semibold">Routes</th>
                    <th className="px-4 py-3 font-semibold">Target</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {routes.days.map((day, index) => (
                    <tr key={`${day.label}-${day.date ?? index}`}>
                      <td className="px-4 py-3 font-medium text-navy">
                        {day.label}
                        {day.date === todayKey ? (
                          <span className="ml-2 text-xs font-semibold text-orange">Today</span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-navy">
                        {day.date ? formatRouteDate(day.date) : "—"}
                      </td>
                      <td className="px-4 py-3 text-navy">{day.countLabel}</td>
                      <td className="px-4 py-3 text-navy">{day.target ?? "—"}</td>
                      <td className="px-4 py-3">
                        <span
                          className={cn(
                            "inline-flex rounded-full px-2.5 py-1 text-xs font-semibold",
                            day.overCapacity
                              ? "bg-amber-50 text-amber-800"
                              : day.count == null
                                ? "bg-slate-100 text-slate-700"
                                : "bg-emerald-50 text-emerald-800"
                          )}
                        >
                          {day.overCapacity ? "Over capacity" : day.count == null ? "No routes" : "OK"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {!vans ? (
        <div className="rounded-xl border border-dashed border-border bg-white p-8 text-center">
          <p className="text-sm font-medium text-navy">No van import yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Open the Amazon fleet page, then import it with the OLOG Chrome plugin.
          </p>
        </div>
      ) : (
        <section className="space-y-3">
          <div className="rounded-xl border border-border bg-white p-4 shadow-sm">
            <h3 className="text-sm font-semibold text-navy">Van list</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Imported {formatAppDate(vans.importedAt)}
              {vans.importedByName ? ` by ${vans.importedByName}` : ""}. {vans.summary}
            </p>
            {vans.rows.length > 0 ? (
              <p className="mt-2 text-sm text-navy">
                {unmatched === 0
                  ? "Every Amazon van matches a van in OLOG."
                  : `${unmatched} Amazon van${unmatched === 1 ? "" : "s"} not in the OLOG fleet.`}
              </p>
            ) : null}
          </div>

          {vans.rows.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-white p-8 text-center">
              <p className="text-sm font-medium text-navy">No VINs were readable yet</p>
              <p className="mt-1 text-sm text-muted-foreground">
                The page was saved. Import it again after the vehicle list is on screen.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border bg-white shadow-sm">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="border-b border-border bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-semibold">VIN</th>
                    <th className="px-4 py-3 font-semibold">OLOG van</th>
                    <th className="px-4 py-3 font-semibold">Match</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {vans.rows.map((row) => (
                    <tr key={row.vin}>
                      <td className="px-4 py-3 font-medium text-navy">{row.vin}</td>
                      <td className="px-4 py-3 text-navy">{row.unitNumber ?? "—"}</td>
                      <td className="px-4 py-3">
                        <span
                          className={cn(
                            "inline-flex rounded-full px-2.5 py-1 text-xs font-semibold",
                            row.statusLabel === "In fleet"
                              ? "bg-emerald-50 text-emerald-800"
                              : row.matched
                                ? "bg-amber-50 text-amber-800"
                                : "bg-red-50 text-red-800"
                          )}
                        >
                          {row.statusLabel}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {vans.missingCount > 0 ? (
            <div className="rounded-xl border border-border bg-white p-4 shadow-sm">
              <p className="text-sm font-medium text-navy">
                {vans.missingCount} OLOG van{vans.missingCount === 1 ? "" : "s"} not on this Amazon
                list
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                {vans.missingUnitNumbers.join(", ")}
                {vans.missingCount > vans.missingUnitNumbers.length ? "…" : ""}
              </p>
            </div>
          ) : null}
        </section>
      )}

      <section className="rounded-xl border border-border bg-white p-4 shadow-sm">
        <h3 className="text-sm font-semibold text-navy">Invoice recon (Amazon Harmony)</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          Harmony bundle: Work Summary zip, Capacity Reliability xlsx, revenue invoice PDF, and
          FANTASTIC invoice PDF. Week starts on Sunday (usually the prior completed week). Upload
          manually here or use Invoice recon in the Chrome plugin.
        </p>

        {canUpload ? (
          <div className="mt-4 rounded-lg border border-dashed border-border bg-slate-50/80 p-4">
            <p className="text-sm font-semibold text-navy">Upload invoice recon</p>
            <div className="mt-3 flex flex-wrap gap-3">
              <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                Station
                <input
                  value={stationCode}
                  onChange={(e) => setStationCode(e.target.value.toUpperCase())}
                  placeholder="WNY2"
                  className="w-28 rounded-lg border border-border bg-white px-3 py-2 text-sm text-navy"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                Week start (Sunday)
                <input
                  type="date"
                  value={reconSunday}
                  onChange={(e) => setReconSunday(e.target.value)}
                  className="rounded-lg border border-border bg-white px-3 py-2 text-sm text-navy"
                />
              </label>
              {weekPreview ? (
                <p className="self-end text-xs text-muted-foreground">Amazon week {weekPreview}</p>
              ) : (
                <p className="self-end text-xs text-amber-800">Pick a Sunday for the week start.</p>
              )}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              WST zip from Harmony · Capacity Reliability xlsx from Supplementary Reports · revenue and
              FANTASTIC PDFs from weekly invoices.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <input
                ref={bundleInputRef}
                type="file"
                multiple
                accept=".zip,.xlsx,.xls,.pdf,application/zip,application/pdf"
                className="hidden"
                onChange={handleBundleSelected}
              />
              <button
                type="button"
                disabled={reconUploading}
                onClick={() => bundleInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-lg bg-navy px-3 py-2 text-sm font-semibold text-white disabled:opacity-60"
              >
                <Upload className="h-4 w-4" />
                {reconUploading ? "Uploading…" : "Upload bundle"}
              </button>
            </div>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {RECON_SLOT_ORDER.map((slot) => (
                <li key={slot} className="flex items-center justify-between gap-2 text-sm">
                  <span className="font-medium text-navy">{SLOT_LABELS[slot]}</span>
                  <input
                    ref={(node) => {
                      if (node) slotInputRefs.current[slot] = node;
                    }}
                    type="file"
                    accept={
                      slot === "wst"
                        ? ".zip,application/zip"
                        : slot === "capacity"
                          ? ".xlsx,.xls"
                          : ".pdf,application/pdf"
                    }
                    className="max-w-[11rem] text-xs"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = "";
                      if (file) void submitRecon({ [slot]: file });
                    }}
                  />
                </li>
              ))}
            </ul>
            {reconError ? (
              <p className="mt-3 text-sm text-destructive">{reconError}</p>
            ) : null}
            {reconNotice ? (
              <p className="mt-3 text-sm text-emerald-800">{reconNotice}</p>
            ) : null}
          </div>
        ) : null}

        {!invoiceRecon ? (
          <p className="mt-3 text-sm text-muted-foreground">No invoice recon import yet.</p>
        ) : (
          <div className="mt-3 space-y-2">
            <p className="text-sm text-navy">
              {invoiceRecon.stationCode} · {invoiceRecon.weekLabel} · imported{" "}
              {formatAppDate(invoiceRecon.importedAt)}
            </p>
            <p className="text-sm text-muted-foreground">{invoiceRecon.summary}</p>
            <ul className="mt-2 space-y-1 text-sm">
              {(Object.keys(SLOT_LABELS) as Array<keyof typeof SLOT_LABELS>).map((key, index) => {
                const slot = invoiceRecon.slots[index];
                const tone =
                  slot?.status === "ok"
                    ? "text-emerald-800"
                    : slot?.status === "not_available"
                      ? "text-amber-800"
                      : "text-red-800";
                return (
                  <li key={key} className="flex flex-col gap-0.5 sm:flex-row sm:gap-2">
                    <span className="min-w-[10rem] font-medium text-navy">{SLOT_LABELS[key]}</span>
                    <span className={cn("text-muted-foreground", tone)}>
                      {slot?.text || "—"}
                      {key === "wst" && slot?.status === "ok" && invoiceRecon.wstCaptureId ? (
                        <>
                          {" "}
                          <a
                            className="font-medium text-teal-700 underline"
                            href={`/api/v1/amazon-imports/captures/${invoiceRecon.wstCaptureId}/download`}
                          >
                            Download zip
                          </a>
                        </>
                      ) : null}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
