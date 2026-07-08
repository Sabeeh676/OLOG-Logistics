"use client";

import { AlertTriangle, CheckCircle2, ClipboardList, Wrench } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { apiClient } from "@/lib/api/client";
import {
  MAINTENANCE_ALERT_LEVEL_CLASSES,
  MAINTENANCE_ALERT_LEVEL_LABELS,
} from "@/lib/fleet/catalog-types";
import {
  MAINTENANCE_STATUS_CLASSES,
  MAINTENANCE_STATUS_LABELS,
  type MaintenanceDueItem,
  type VehicleMaintenanceSummary,
} from "@/lib/fleet/maintenance";
import { INSPECTION_TYPE_LABELS } from "@/lib/inspections/types";
import type { VehicleRecord } from "@/lib/vehicles/types";
import { formatAppDate } from "@/lib/format/date";
import { cn } from "@/lib/utils";

type FleetReviewQueueItem =
  | {
      kind: "inspection";
      id: string;
      submittedAt: string;
      inspectionType: string;
      status: string;
      mileage: number | null;
      hasDefects: boolean;
      vehicle: {
        id: string;
        unitNumber: string;
        licensePlate: string | null;
      } | null;
      inspectorName: string;
    }
  | {
      kind: "maintenance";
      vehicleId: string;
      unitNumber: string;
      licensePlate: string | null;
      make: string | null;
      currentMileage: number | null;
      overdueCount: number;
      dueCount: number;
      topItem: {
        serviceName: string;
        status: string;
        dueAtMileage: number;
      } | null;
    };

type FleetMaintenanceResponse = {
  summaries: VehicleMaintenanceSummary[];
  actionableMaintenanceCount: number;
  needsIntakeCount: number;
  needsProfileCount: number;
  reviewQueue: FleetReviewQueueItem[];
};

type FleetMaintenancePanelProps = {
  vehicles: VehicleRecord[];
  canManage: boolean;
  onVehiclesChanged: () => Promise<void>;
};

function formatMiles(value: number | null | undefined): string {
  if (value == null) return "—";
  return `${value.toLocaleString()} mi`;
}

export function FleetMaintenancePanel({
  vehicles,
  canManage,
  onVehiclesChanged,
}: FleetMaintenancePanelProps) {
  const [data, setData] = useState<FleetMaintenanceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);
  const [intakeVehicleId, setIntakeVehicleId] = useState("");
  const [intakeMileage, setIntakeMileage] = useState("");
  const [intakeNotes, setIntakeNotes] = useState("");
  const [intakeSaving, setIntakeSaving] = useState(false);
  const [completeMileage, setCompleteMileage] = useState("");
  const [completeNotes, setCompleteNotes] = useState("");
  const [completingKey, setCompletingKey] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  const vehicleMap = useMemo(
    () => new Map(vehicles.map((vehicle) => [vehicle.id, vehicle])),
    [vehicles]
  );

  const refresh = useCallback(async () => {
    setError("");
    try {
      const response = await apiClient<FleetMaintenanceResponse>("/api/v1/fleet/maintenance");
      setData(response);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load fleet maintenance.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const selectedSummary = useMemo(
    () => data?.summaries.find((summary) => summary.vehicleId === selectedVehicleId) ?? null,
    [data, selectedVehicleId]
  );

  const selectedVehicle = selectedVehicleId
    ? vehicleMap.get(selectedVehicleId) ?? null
    : null;

  async function handleIntakeSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!intakeVehicleId || !intakeMileage.trim()) {
      setNotice("Select a vehicle and enter mileage.");
      return;
    }

    setIntakeSaving(true);
    setNotice("");
    try {
      await apiClient("/api/v1/vehicle-inspections", {
        method: "POST",
        body: JSON.stringify({
          vehicleId: intakeVehicleId,
          inspectionType: "NEW_VEHICLE",
          mileage: Number.parseInt(intakeMileage, 10),
          defectNotes: intakeNotes.trim() || undefined,
        }),
      });
      setIntakeMileage("");
      setIntakeNotes("");
      setNotice("New vehicle intake recorded.");
      await onVehiclesChanged();
      await refresh();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Intake failed.");
    } finally {
      setIntakeSaving(false);
    }
  }

  async function markInspectionReviewed(id: string) {
    setNotice("");
    try {
      await apiClient(`/api/v1/vehicle-inspections/${id}`, { method: "PATCH" });
      setNotice("Inspection marked reviewed.");
      await refresh();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Could not mark reviewed.");
    }
  }

  async function completeMaintenance(item: MaintenanceDueItem) {
    if (!selectedVehicleId || !completeMileage.trim()) {
      setNotice("Enter the mileage when service was completed.");
      return;
    }

    setCompletingKey(item.serviceKey);
    setNotice("");
    try {
      await apiClient(`/api/v1/vehicles/${selectedVehicleId}/maintenance`, {
        method: "POST",
        body: JSON.stringify({
          serviceKey: item.serviceKey,
          completedMileage: Number.parseInt(completeMileage, 10),
          notes: completeNotes.trim() || undefined,
        }),
      });
      setCompleteMileage("");
      setCompleteNotes("");
      setNotice(`${item.serviceName} marked complete.`);
      await onVehiclesChanged();
      await refresh();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Could not complete maintenance.");
    } finally {
      setCompletingKey(null);
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-border bg-white p-8 text-sm text-muted-foreground shadow-sm">
        Loading fleet maintenance…
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
        {error}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-border bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            PM Due / Overdue
          </p>
          <p className="mt-2 text-3xl font-bold text-navy">
            {data?.actionableMaintenanceCount ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Needs Intake
          </p>
          <p className="mt-2 text-3xl font-bold text-navy">{data?.needsIntakeCount ?? 0}</p>
        </div>
        <div className="rounded-xl border border-border bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Needs Profile
          </p>
          <p className="mt-2 text-3xl font-bold text-navy">{data?.needsProfileCount ?? 0}</p>
        </div>
        <div className="rounded-xl border border-border bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Review Queue
          </p>
          <p className="mt-2 text-3xl font-bold text-navy">{data?.reviewQueue.length ?? 0}</p>
        </div>
      </div>

      {notice && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {notice}
        </div>
      )}

      {canManage && (
        <div className="rounded-xl border border-border bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center gap-2">
            <ClipboardList className="h-5 w-5 text-orange" />
            <h3 className="text-lg font-semibold text-navy">New Vehicle Intake</h3>
          </div>
          <p className="mb-4 text-sm text-muted-foreground">
            Record baseline mileage when a vehicle enters the fleet. PM schedules are matched by make
            (Ford, Ram, Mercedes).
          </p>
          <form onSubmit={handleIntakeSubmit} className="grid gap-4 md:grid-cols-3">
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-navy">Vehicle</span>
              <select
                value={intakeVehicleId}
                onChange={(e) => setIntakeVehicleId(e.target.value)}
                className="w-full rounded-lg border border-input px-3 py-2 outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
              >
                <option value="">Select vehicle…</option>
                {vehicles
                  .filter((vehicle) => vehicle.isActive)
                  .map((vehicle) => (
                    <option key={vehicle.id} value={vehicle.id}>
                      {vehicle.unitNumber} — {[vehicle.make, vehicle.model].filter(Boolean).join(" ")}
                    </option>
                  ))}
              </select>
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-navy">Odometer (miles)</span>
              <input
                type="number"
                min={0}
                value={intakeMileage}
                onChange={(e) => setIntakeMileage(e.target.value)}
                className="w-full rounded-lg border border-input px-3 py-2 outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                placeholder="Required"
              />
            </label>
            <label className="block text-sm md:col-span-1">
              <span className="mb-1 block font-medium text-navy">Notes (optional)</span>
              <input
                value={intakeNotes}
                onChange={(e) => setIntakeNotes(e.target.value)}
                className="w-full rounded-lg border border-input px-3 py-2 outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
              />
            </label>
            <div className="md:col-span-3">
              <button
                type="submit"
                disabled={intakeSaving}
                className="rounded-lg bg-orange px-4 py-2 text-sm font-semibold text-orange-foreground hover:bg-orange-hover disabled:opacity-60"
              >
                {intakeSaving ? "Saving…" : "Record Intake"}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
        <div className="rounded-xl border border-border bg-white shadow-sm">
          <div className="border-b border-border px-4 py-3">
            <h3 className="font-semibold text-navy">Maintenance by Vehicle</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-canvas/80 text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="px-4 py-3 font-semibold">Unit</th>
                  <th className="px-4 py-3 font-semibold">Make</th>
                  <th className="px-4 py-3 font-semibold">Current Miles</th>
                  <th className="px-4 py-3 font-semibold">PM Status</th>
                  <th className="px-4 py-3 font-semibold">Next Due</th>
                </tr>
              </thead>
              <tbody>
                {(data?.summaries ?? []).map((summary) => {
                  const vehicle = vehicleMap.get(summary.vehicleId);
                  const topItem =
                    summary.items.find((item) => item.status === "OVERDUE") ??
                    summary.items.find((item) => item.status === "DUE") ??
                    summary.items[0] ??
                    null;

                  return (
                    <tr
                      key={summary.vehicleId}
                      className={cn(
                        "cursor-pointer border-b border-border last:border-0 hover:bg-canvas/50",
                        selectedVehicleId === summary.vehicleId && "bg-orange/5"
                      )}
                      onClick={() => setSelectedVehicleId(summary.vehicleId)}
                    >
                      <td className="px-4 py-3 font-medium text-navy">
                        {vehicle?.unitNumber ?? "—"}
                      </td>
                      <td className="px-4 py-3">{vehicle?.make ?? "—"}</td>
                      <td className="px-4 py-3">{formatMiles(summary.currentMileage)}</td>
                      <td className="px-4 py-3">
                        {summary.needsIntake ? (
                          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                            Needs intake
                          </span>
                        ) : summary.needsProfile ? (
                          <span className="rounded-full bg-orange/10 px-2.5 py-0.5 text-xs font-medium text-orange">
                            Needs profile
                          </span>
                        ) : summary.overdueCount > 0 ? (
                          <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700">
                            {summary.overdueCount} overdue
                          </span>
                        ) : summary.dueCount > 0 ? (
                          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                            {summary.dueCount} due soon
                          </span>
                        ) : (
                          <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                            On track
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {topItem
                          ? `${topItem.serviceName} @ ${topItem.dueAtMileage.toLocaleString()} mi`
                          : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-white shadow-sm">
          <div className="border-b border-border px-4 py-3">
            <h3 className="font-semibold text-navy">Review Queue</h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Inspections and PM items for supervisor review (target 3×/week).
            </p>
          </div>
          <div className="max-h-[520px] space-y-3 overflow-y-auto p-4">
            {(data?.reviewQueue ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">Nothing pending review.</p>
            ) : (
              data?.reviewQueue.map((item) =>
                item.kind === "inspection" ? (
                  <div key={`inspection-${item.id}`} className="rounded-lg border border-border p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-medium text-navy">
                          {INSPECTION_TYPE_LABELS[
                            item.inspectionType as keyof typeof INSPECTION_TYPE_LABELS
                          ] ?? item.inspectionType}
                          {item.vehicle ? ` — ${item.vehicle.unitNumber}` : ""}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {item.inspectorName} · {formatAppDate(item.submittedAt)}
                          {item.mileage != null ? ` · ${item.mileage.toLocaleString()} mi` : ""}
                        </p>
                        {item.hasDefects && (
                          <p className="mt-1 text-xs font-medium text-amber-800">Defects reported</p>
                        )}
                      </div>
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => void markInspectionReviewed(item.id)}
                          className="rounded-md border border-border px-2 py-1 text-xs font-medium text-navy hover:bg-muted"
                        >
                          Mark reviewed
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div
                    key={`maintenance-${item.vehicleId}`}
                    className="rounded-lg border border-border p-3"
                  >
                    <p className="font-medium text-navy">
                      PM — Unit {item.unitNumber}
                      {item.make ? ` (${item.make})` : ""}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {item.overdueCount > 0
                        ? `${item.overdueCount} overdue`
                        : `${item.dueCount} due soon`}
                      {item.currentMileage != null
                        ? ` · ${item.currentMileage.toLocaleString()} mi`
                        : ""}
                    </p>
                    {item.topItem && (
                      <p className="mt-1 text-xs text-amber-800">
                        {item.topItem.serviceName} due @ {item.topItem.dueAtMileage.toLocaleString()}{" "}
                        mi
                      </p>
                    )}
                  </div>
                )
              )
            )}
          </div>
        </div>
      </div>

      {selectedSummary && selectedVehicle && (
        <div className="rounded-xl border border-border bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center gap-2">
            <Wrench className="h-5 w-5 text-orange" />
            <h3 className="text-lg font-semibold text-navy">
              {selectedVehicle.unitNumber} — PM Schedule
            </h3>
          </div>

          {selectedSummary.needsIntake ? (
            <p className="text-sm text-amber-800">
              Record a new vehicle intake to activate maintenance tracking.
            </p>
          ) : selectedSummary.needsProfile ? (
            <p className="text-sm text-amber-800">
              Assign a maintenance profile to this vehicle in Fleet Registry.
            </p>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">
                Profile: {selectedSummary.maintenanceProfileName ?? "—"} · Baseline{" "}
                {formatMiles(selectedSummary.baselineMileage)} · Current{" "}
                {formatMiles(selectedSummary.currentMileage)}
              </p>
              {selectedSummary.items.map((item) => (
                <div
                  key={item.serviceKey}
                  className="flex flex-col gap-3 rounded-lg border border-border p-4 md:flex-row md:items-center md:justify-between"
                >
                  <div>
                    <p className="font-medium text-navy">{item.serviceName}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Every {item.intervalMiles.toLocaleString()} mi · Due @{" "}
                      {item.dueAtMileage.toLocaleString()} mi ·{" "}
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 font-medium",
                          MAINTENANCE_ALERT_LEVEL_CLASSES[item.alertLevel]
                        )}
                      >
                        {MAINTENANCE_ALERT_LEVEL_LABELS[item.alertLevel]}
                      </span>
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-0.5 text-xs font-medium",
                        MAINTENANCE_STATUS_CLASSES[item.status]
                      )}
                    >
                      {MAINTENANCE_STATUS_LABELS[item.status]}
                    </span>
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-0.5 text-xs font-medium",
                        MAINTENANCE_ALERT_LEVEL_CLASSES[item.alertLevel]
                      )}
                    >
                      {MAINTENANCE_ALERT_LEVEL_LABELS[item.alertLevel]}
                    </span>
                    {canManage && item.status !== "UPCOMING" && (
                      <button
                        type="button"
                        onClick={() => void completeMaintenance(item)}
                        disabled={completingKey === item.serviceKey}
                        className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1.5 text-xs font-medium text-navy hover:bg-muted disabled:opacity-60"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {completingKey === item.serviceKey ? "Saving…" : "Mark complete"}
                      </button>
                    )}
                  </div>
                </div>
              ))}

              {canManage && selectedSummary.items.some((item) => item.status !== "UPCOMING") && (
                <div className="grid gap-3 border-t border-border pt-4 md:grid-cols-2">
                  <label className="block text-sm">
                    <span className="mb-1 block font-medium text-navy">
                      Completion mileage (for mark complete)
                    </span>
                    <input
                      type="number"
                      min={0}
                      value={completeMileage}
                      onChange={(e) => setCompleteMileage(e.target.value)}
                      className="w-full rounded-lg border border-input px-3 py-2 outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                      placeholder={selectedSummary.currentMileage?.toString() ?? "Miles"}
                    />
                  </label>
                  <label className="block text-sm">
                    <span className="mb-1 block font-medium text-navy">Notes (optional)</span>
                    <input
                      value={completeNotes}
                      onChange={(e) => setCompleteNotes(e.target.value)}
                      className="w-full rounded-lg border border-input px-3 py-2 outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                    />
                  </label>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {!selectedSummary && (
        <div className="flex items-center gap-2 rounded-lg border border-dashed border-border px-4 py-3 text-sm text-muted-foreground">
          <AlertTriangle className="h-4 w-4" />
          Select a vehicle row to view its full PM schedule.
        </div>
      )}
    </div>
  );
}
