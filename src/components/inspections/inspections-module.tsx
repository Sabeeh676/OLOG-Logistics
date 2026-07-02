"use client";

import { AlertTriangle, Camera, CheckCircle2, ClipboardCheck, X } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { apiClient } from "@/lib/api/client";
import {
  INSPECTION_TYPE_LABELS,
  serializeInspection,
  type InspectionFormValues,
  type InspectionRecord,
  type InspectionType,
} from "@/lib/inspections/types";
import { MAX_INSPECTION_PHOTOS } from "@/lib/validations/inspections";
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
  defectPhotos: [],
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
  const photoInputRef = useRef<HTMLInputElement>(null);

  const refresh = useCallback(async () => {
    const data = await apiClient<Record<string, unknown>[]>(
      "/api/v1/vehicle-inspections?mine=true"
    );
    setInspections(data.map((row) => serializeInspection(row as never)));
  }, []);

  function setCheck(key: keyof Pick<InspectionFormValues, "tiresOk" | "brakesOk" | "lightsOk" | "fluidsOk">, passed: boolean) {
    setForm((prev) => ({ ...prev, [key]: passed }));
  }

  function readFileAsDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          resolve(reader.result);
        } else {
          reject(new Error("Could not read image file."));
        }
      };
      reader.onerror = () => reject(new Error("Could not read image file."));
      reader.readAsDataURL(file);
    });
  }

  async function handlePhotosSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";

    if (files.length === 0) return;

    const remaining = MAX_INSPECTION_PHOTOS - form.defectPhotos.length;
    if (remaining <= 0) {
      setNotice(`You can attach up to ${MAX_INSPECTION_PHOTOS} photos.`);
      return;
    }

    try {
      const selected = files.slice(0, remaining);
      const dataUrls = await Promise.all(selected.map(readFileAsDataUrl));
      setForm((prev) => ({
        ...prev,
        defectPhotos: [...prev.defectPhotos, ...dataUrls].slice(0, MAX_INSPECTION_PHOTOS),
      }));
      setNotice("");
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Failed to add photo.");
    }
  }

  function removePhoto(index: number) {
    setForm((prev) => ({
      ...prev,
      defectPhotos: prev.defectPhotos.filter((_, i) => i !== index),
    }));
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
          defectPhotos:
            form.defectPhotos.length > 0 ? form.defectPhotos : undefined,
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
        )}

        <div>
          <label htmlFor="mileage" className="mb-1.5 block text-sm font-medium text-navy">
            Odometer (miles)
          </label>
          <input
            id="mileage"
            type="number"
            min={0}
            step={1}
            value={form.mileage}
            onChange={(e) => setForm({ ...form, mileage: e.target.value })}
            className="w-full rounded-lg border border-input px-3 py-2 text-sm"
            placeholder="e.g. 45230"
          />
          <p className="mt-1 text-xs text-muted-foreground">
            Enter the vehicle odometer reading in miles (US standard).
          </p>
        </div>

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
            placeholder="Add observations, defect details, or other notes…"
          />
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <label className="text-sm font-medium text-navy">Photos (optional)</label>
            <span className="text-xs text-muted-foreground">
              {form.defectPhotos.length}/{MAX_INSPECTION_PHOTOS}
            </span>
          </div>
          <input
            ref={photoInputRef}
            type="file"
            accept="image/png,image/jpeg,image/jpg"
            multiple
            className="hidden"
            onChange={(e) => void handlePhotosSelected(e)}
          />
          <div className="flex flex-wrap gap-2">
            {form.defectPhotos.map((photo, index) => (
              <div key={`${index}-${photo.slice(0, 24)}`} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photo}
                  alt={`Inspection photo ${index + 1}`}
                  className="h-20 w-20 rounded-lg border border-border object-cover"
                />
                <button
                  type="button"
                  onClick={() => removePhoto(index)}
                  className="absolute -right-1.5 -top-1.5 rounded-full bg-navy p-0.5 text-white shadow"
                  aria-label="Remove photo"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
            {form.defectPhotos.length < MAX_INSPECTION_PHOTOS && (
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                className="flex h-20 w-20 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-border bg-muted/30 text-xs text-muted-foreground hover:bg-muted/60"
              >
                <Camera className="h-4 w-4" />
                Add photo
              </button>
            )}
          </div>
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
                      {inspection.mileage != null
                        ? ` · ${inspection.mileage.toLocaleString()} mi`
                        : ""}
                    </p>
                    {inspection.defectNotes ? (
                      <p className="mt-1 text-sm text-navy/80">{inspection.defectNotes}</p>
                    ) : null}
                    {inspection.defectPhotos.length > 0 ? (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {inspection.defectPhotos.map((photoUrl) => (
                          <a
                            key={photoUrl}
                            href={photoUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="block overflow-hidden rounded-md border border-border"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={photoUrl}
                              alt="Inspection attachment"
                              className="h-16 w-16 object-cover"
                            />
                          </a>
                        ))}
                      </div>
                    ) : null}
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
