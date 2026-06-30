"use client";

import { AlertTriangle, CheckCircle2, ClipboardCheck } from "lucide-react";
import { useCallback, useState } from "react";
import { apiClient } from "@/lib/api/client";
import {
  INSPECTION_TYPE_LABELS,
  serializeInspection,
  type InspectionFormValues,
  type InspectionRecord,
  type InspectionType,
} from "@/lib/inspections/types";
import { formatAppDate } from "@/lib/format/date";
import { cn } from "@/lib/utils";

type VehicleOption = {
  id: string;
  label: string;
};

type InspectionsModuleProps = {
  vehicles: VehicleOption[];
  initialInspections: InspectionRecord[];
};

const EMPTY_FORM: InspectionFormValues = {
  inspectionType: "PRE_TRIP",
  vehicleId: "",
  tiresOk: true,
  brakesOk: true,
  lightsOk: true,
  fluidsOk: true,
  fuelLevel: "",
  mileage: "",
  defectNotes: "",
};

const CHECKLIST_ITEMS = [
  { key: "tiresOk" as const, label: "Tires" },
  { key: "brakesOk" as const, label: "Brakes" },
  { key: "lightsOk" as const, label: "Lights" },
  { key: "fluidsOk" as const, label: "Fluid Levels" },
];

export function InspectionsModule({
  vehicles,
  initialInspections,
}: InspectionsModuleProps) {
  const [form, setForm] = useState<InspectionFormValues>(EMPTY_FORM);
  const [inspections, setInspections] = useState(initialInspections);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async () => {
    const data = await apiClient<Record<string, unknown>[]>(
      "/api/v1/vehicle-inspections?mine=true"
    );
    setInspections(data.map((row) => serializeInspection(row as never)));
  }, []);

  function setCheck(key: keyof Pick<InspectionFormValues, "tiresOk" | "brakesOk" | "lightsOk" | "fluidsOk">, passed: boolean) {
    setForm((prev) => ({ ...prev, [key]: passed }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setNotice("");

    try {
      if (!form.vehicleId) {
        setNotice("Select a vehicle.");
        return;
      }

      const result = await apiClient<Record<string, unknown>>("/api/v1/vehicle-inspections", {
        method: "POST",
        body: JSON.stringify({
          vehicleId: form.vehicleId,
          inspectionType: form.inspectionType,
          tiresOk: form.tiresOk,
          brakesOk: form.brakesOk,
          lightsOk: form.lightsOk,
          fluidsOk: form.fluidsOk,
          fuelLevel: form.fuelLevel || undefined,
          mileage: form.mileage ? Number(form.mileage) : undefined,
          defectNotes: form.defectNotes || undefined,
        }),
      });

      const failed = !form.tiresOk || !form.brakesOk || !form.lightsOk || !form.fluidsOk;
      setNotice(
        failed
          ? "Inspection submitted. Vehicle flagged for maintenance due to failed items."
          : "Inspection submitted successfully."
      );
      setForm(EMPTY_FORM);
      await refresh();
      void result;
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Failed to submit inspection");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-navy">Vehicle Inspections</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Complete pre-trip or post-trip checklists. Failed critical items flag the vehicle
          automatically.
        </p>
      </div>

      {notice && (
        <div
          className={cn(
            "rounded-lg border px-4 py-3 text-sm",
            notice.toLowerCase().includes("fail") || notice.toLowerCase().includes("maintenance")
              ? "border-amber-200 bg-amber-50 text-amber-900"
              : "border-emerald-200 bg-emerald-50 text-emerald-800"
          )}
        >
          {notice}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-xl border border-border bg-white p-4 shadow-sm sm:p-6"
      >
        <div className="flex items-center gap-2">
          <ClipboardCheck className="h-5 w-5 text-orange" />
          <h3 className="text-lg font-semibold text-navy">New Inspection</h3>
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          {(["PRE_TRIP", "POST_TRIP"] as InspectionType[]).map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => setForm({ ...form, inspectionType: type })}
              className={cn(
                "rounded-lg border px-4 py-3 text-sm font-medium transition-colors",
                form.inspectionType === type
                  ? "border-orange bg-orange/10 text-orange"
                  : "border-border text-navy hover:bg-muted"
              )}
            >
              {INSPECTION_TYPE_LABELS[type]}
            </button>
          ))}
        </div>

        <div>
          <label htmlFor="vehicleId" className="mb-1.5 block text-sm font-medium text-navy">
            Vehicle
          </label>
          <select
            id="vehicleId"
            required
            value={form.vehicleId}
            onChange={(e) => setForm({ ...form, vehicleId: e.target.value })}
            className="w-full rounded-lg border border-input px-3 py-3 text-sm"
          >
            <option value="">Select vehicle…</option>
            {vehicles.map((vehicle) => (
              <option key={vehicle.id} value={vehicle.id}>
                {vehicle.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-3">
          <p className="text-sm font-medium text-navy">Checklist</p>
          {CHECKLIST_ITEMS.map((item) => {
            const passed = form[item.key];
            return (
              <div
                key={item.key}
                className="flex items-center justify-between rounded-lg border border-border p-3"
              >
                <span className="text-sm font-medium text-navy">{item.label}</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setCheck(item.key, true)}
                    className={cn(
                      "rounded-md px-3 py-1.5 text-xs font-semibold",
                      passed
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-slate-100 text-slate-500"
                    )}
                  >
                    Pass
                  </button>
                  <button
                    type="button"
                    onClick={() => setCheck(item.key, false)}
                    className={cn(
                      "rounded-md px-3 py-1.5 text-xs font-semibold",
                      !passed
                        ? "bg-red-50 text-red-700"
                        : "bg-slate-100 text-slate-500"
                    )}
                  >
                    Fail
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {form.inspectionType === "POST_TRIP" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="fuelLevel" className="mb-1.5 block text-sm font-medium text-navy">
                Fuel Level
              </label>
              <select
                id="fuelLevel"
                value={form.fuelLevel}
                onChange={(e) => setForm({ ...form, fuelLevel: e.target.value })}
                className="w-full rounded-lg border border-input px-3 py-2 text-sm"
              >
                <option value="">Select…</option>
                <option value="Full">Full</option>
                <option value="3/4">3/4</option>
                <option value="1/2">1/2</option>
                <option value="1/4">1/4</option>
                <option value="Empty">Empty</option>
              </select>
            </div>
            <div>
              <label htmlFor="mileage" className="mb-1.5 block text-sm font-medium text-navy">
                Mileage
              </label>
              <input
                id="mileage"
                type="number"
                min={0}
                value={form.mileage}
                onChange={(e) => setForm({ ...form, mileage: e.target.value })}
                className="w-full rounded-lg border border-input px-3 py-2 text-sm"
              />
            </div>
          </div>
        )}

        <div>
          <label htmlFor="defectNotes" className="mb-1.5 block text-sm font-medium text-navy">
            Notes (optional)
          </label>
          <textarea
            id="defectNotes"
            rows={3}
            value={form.defectNotes}
            onChange={(e) => setForm({ ...form, defectNotes: e.target.value })}
            className="w-full rounded-lg border border-input px-3 py-2 text-sm"
            placeholder="Describe any defects or observations…"
          />
        </div>

        {(!form.tiresOk || !form.brakesOk || !form.lightsOk || !form.fluidsOk) && (
          <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            Failed critical items will mark this vehicle as MAINTENANCE or OUT OF SERVICE.
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-orange px-4 py-3 text-sm font-semibold text-orange-foreground disabled:opacity-60"
        >
          <CheckCircle2 className="h-4 w-4" />
          {saving ? "Submitting…" : "Submit Inspection"}
        </button>
      </form>

      <div className="rounded-xl border border-border bg-white shadow-sm">
        <div className="border-b border-border p-4">
          <h3 className="text-lg font-semibold text-navy">Recent Inspections</h3>
        </div>
        <div className="divide-y divide-border">
          {inspections.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">No inspections yet.</p>
          ) : (
            inspections.map((inspection) => (
              <div key={inspection.id} className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-medium text-navy">
                      {INSPECTION_TYPE_LABELS[inspection.inspectionType]}
                      {inspection.vehicle ? ` · ${inspection.vehicle.unitNumber}` : ""}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {formatAppDate(inspection.submittedAt)}
                    </p>
                  </div>
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-xs font-medium",
                      inspection.hasDefects
                        ? "bg-red-50 text-red-700"
                        : "bg-emerald-50 text-emerald-700"
                    )}
                  >
                    {inspection.hasDefects ? "Defects" : "Clear"}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
