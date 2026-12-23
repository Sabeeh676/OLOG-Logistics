"use client";

import { RefreshCw, Truck } from "lucide-react";
import { useState } from "react";
import { formatRouteDate } from "@/components/scheduling/amazon-route-demand";
import { apiClient } from "@/lib/api/client";
import { useHydrated } from "@/hooks/use-hydrated";
import type { AmazonOperationsSnapshot } from "@/lib/amazon-imports/operations";
import type { InvoiceReconSummary } from "@/lib/amazon-imports/invoice-recon-types";
import { SLOT_LABELS } from "@/lib/amazon-imports/invoice-recon-types";
import { calendarDateKey } from "@/lib/amazon-imports/operations";
import { formatAppDate } from "@/lib/format/date";
import { cn } from "@/lib/utils";

type RoutesVansModuleProps = {
  tenantName: string | null;
  initialOperations: AmazonOperationsSnapshot;
  initialInvoiceRecon?: InvoiceReconSummary | null;
};

export function RoutesVansModule({
  tenantName,
  initialOperations,
  initialInvoiceRecon = null,
}: RoutesVansModuleProps) {
  const [operations, setOperations] = useState(initialOperations);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const hydrated = useHydrated();
  const todayKey = hydrated ? calendarDateKey(new Date()) : null;

  async function refresh() {
    setLoading(true);
    setError("");
    try {
      const data = await apiClient<AmazonOperationsSnapshot>("/api/v1/amazon-imports/operations");
      setOperations(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load routes and vans.");
    } finally {
      setLoading(false);
    }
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
          DriveIQ-style bundle: WST zip, Capacity Reliability xlsx, revenue + FANTASTIC PDFs. Enable
          Invoice recon files in Settings → Daily Sync, then Sync now (plugin v1.12+). Uses the prior
          completed week (Sunday start).
        </p>
        {!initialInvoiceRecon ? (
          <p className="mt-3 text-sm text-muted-foreground">No invoice recon import yet.</p>
        ) : (
          <div className="mt-3 space-y-2">
            <p className="text-sm text-navy">
              {initialInvoiceRecon.stationCode} · {initialInvoiceRecon.weekLabel} · imported{" "}
              {formatAppDate(initialInvoiceRecon.importedAt)}
            </p>
            <p className="text-sm text-muted-foreground">{initialInvoiceRecon.summary}</p>
            <ul className="mt-2 space-y-1 text-sm">
              {(Object.keys(SLOT_LABELS) as Array<keyof typeof SLOT_LABELS>).map((key, index) => {
                const slot = initialInvoiceRecon.slots[index];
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
                      {key === "wst" &&
                      slot?.status === "ok" &&
                      initialInvoiceRecon.wstCaptureId ? (
                        <>
                          {" "}
                          <a
                            className="font-medium text-teal-700 underline"
                            href={`/api/v1/amazon-imports/captures/${initialInvoiceRecon.wstCaptureId}/download`}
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
