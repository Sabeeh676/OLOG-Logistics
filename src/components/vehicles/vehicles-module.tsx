"use client";

import { Car, Pencil, Plus, Search, Upload, X } from "lucide-react";
import { useCallback, useMemo, useRef, useState } from "react";
import { apiClient } from "@/lib/api/client";
import {
  formatDate,
  getVehicleComplianceStatus,
  isInsuranceExpired,
  isInsuranceExpiringSoon,
  serializeVehicle,
  VEHICLE_STATUS_LABELS,
  vehicleToFormValues,
  type VehicleFormValues,
  type VehicleRecord,
  type VehicleStatus,
} from "@/lib/vehicles/types";
import { cn } from "@/lib/utils";

type VehiclesModuleProps = {
  initialVehicles: VehicleRecord[];
  canManage: boolean;
  tenantName: string | null;
};

const EMPTY_FORM: VehicleFormValues = {
  make: "",
  model: "",
  year: "",
  licensePlate: "",
  status: "ACTIVE",
  insuranceExpiration: "",
  vin: "",
};

const STATUS_OPTIONS: VehicleStatus[] = ["ACTIVE", "OUT_OF_SERVICE", "MAINTENANCE"];

function normalizeVehicle(raw: Record<string, unknown>): VehicleRecord {
  return serializeVehicle({
    id: raw.id as string,
    tenantId: raw.tenantId as string,
    unitNumber: raw.unitNumber as string,
    make: (raw.make as string | null) ?? null,
    model: (raw.model as string | null) ?? null,
    year: (raw.year as number | null) ?? null,
    licensePlate: (raw.licensePlate as string | null) ?? null,
    vin: (raw.vin as string | null) ?? null,
    status: raw.status as VehicleStatus,
    insuranceExpiration: raw.insuranceExpiration
      ? new Date(raw.insuranceExpiration as string)
      : null,
    isActive: raw.isActive as boolean,
    createdAt: new Date(raw.createdAt as string),
    updatedAt: new Date(raw.updatedAt as string),
  });
}

export function VehiclesModule({
  initialVehicles,
  canManage,
  tenantName,
}: VehiclesModuleProps) {
  const [vehicles, setVehicles] = useState(initialVehicles);
  const [search, setSearch] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<VehicleFormValues>(EMPTY_FORM);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const csvInputRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return vehicles.filter((vehicle) => {
      if (!showInactive && !vehicle.isActive) return false;
      if (!query) return true;

      const haystack = [
        vehicle.unitNumber,
        vehicle.make ?? "",
        vehicle.model ?? "",
        vehicle.licensePlate ?? "",
        vehicle.vin ?? "",
        VEHICLE_STATUS_LABELS[vehicle.status],
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(query);
    });
  }, [vehicles, search, showInactive]);

  const refreshVehicles = useCallback(async () => {
    const data = await apiClient<Record<string, unknown>[]>("/api/v1/vehicles");
    setVehicles(data.map(normalizeVehicle));
  }, []);

  function openCreate() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setError("");
    setPanelOpen(true);
  }

  function openEdit(vehicle: VehicleRecord) {
    setEditingId(vehicle.id);
    setForm(vehicleToFormValues(vehicle));
    setError("");
    setPanelOpen(true);
  }

  function closePanel() {
    setPanelOpen(false);
    setEditingId(null);
    setForm(EMPTY_FORM);
    setError("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSaving(true);

    try {
      const payload = {
        make: form.make,
        model: form.model,
        year: Number(form.year),
        licensePlate: form.licensePlate,
        status: form.status,
        insuranceExpiration: form.insuranceExpiration || undefined,
        vin: form.vin || undefined,
      };

      if (editingId) {
        await apiClient(`/api/v1/vehicles/${editingId}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      } else {
        await apiClient("/api/v1/vehicles", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }

      await refreshVehicles();
      closePanel();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save vehicle");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeactivate(id: string) {
    if (!confirm("Deactivate this vehicle? It will be marked out of service.")) {
      return;
    }

    try {
      await apiClient(`/api/v1/vehicles/${id}`, { method: "DELETE" });
      await refreshVehicles();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to deactivate vehicle");
    }
  }

  function openCsvPicker() {
    setImportNotice(null);
    csvInputRef.current?.click();
  }

  async function handleCsvSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";

    if (!file) return;

    if (!file.name.toLowerCase().endsWith(".csv")) {
      setImportNotice("Please select a .csv file.");
      return;
    }

    setImporting(true);
    setImportNotice(null);

    try {
      const { parseVehicleCsvFile } = await import("@/lib/vehicles/parse-csv-client");
      const { rows, fileName } = await parseVehicleCsvFile(file);

      const data = await apiClient<{
        message: string;
        created: number;
        invalidRows: number;
        skipped: number;
        skippedLicensePlates: string[];
        parseErrors: { rowNumber: number; message: string }[];
      }>("/api/v1/vehicles/bulk-import", {
        method: "POST",
        body: JSON.stringify({ rows, fileName }),
      });

      const parts = [data.message];
      if (data.invalidRows > 0) {
        parts.push(`${data.invalidRows} row(s) failed validation.`);
      }
      if (data.skipped > 0) {
        parts.push(
          `${data.skipped} duplicate license plate(s) skipped${data.skippedLicensePlates.length ? `: ${data.skippedLicensePlates.join(", ")}` : ""}.`
        );
      }

      setImportNotice(parts.join(" "));
      await refreshVehicles();
    } catch (err) {
      setImportNotice(err instanceof Error ? err.message : "CSV import failed");
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-navy">Fleet Registry</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {canManage
              ? `Manage company vehicles${tenantName ? ` for ${tenantName}` : ""}.`
              : `Read-only fleet directory${tenantName ? ` for ${tenantName}` : ""}.`}
          </p>
          {!canManage && (
            <p className="mt-2 inline-flex rounded-full bg-navy/5 px-3 py-1 text-xs font-medium text-navy">
              Supervisor view — editing restricted to Company Administrators
            </p>
          )}
        </div>

        {canManage && (
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={csvInputRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={handleCsvSelected}
            />
            <button
              type="button"
              onClick={openCsvPicker}
              disabled={importing}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-navy/20 bg-white px-4 py-2.5 text-sm font-semibold text-navy transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange focus-visible:ring-offset-2 disabled:opacity-60"
            >
              <Upload className="h-4 w-4" />
              {importing ? "Importing…" : "Import CSV"}
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-orange px-4 py-2.5 text-sm font-semibold text-orange-foreground transition-colors hover:bg-orange-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange focus-visible:ring-offset-2"
            >
              <Plus className="h-4 w-4" />
              Add Vehicle
            </button>
          </div>
        )}
      </div>

      {importNotice && (
        <div
          className={cn(
            "rounded-lg border px-4 py-3 text-sm",
            importNotice.toLowerCase().includes("fail") ||
              importNotice.toLowerCase().includes("error") ||
              importNotice.toLowerCase().includes("invalid")
              ? "border-destructive/30 bg-destructive/10 text-destructive"
              : "border-emerald-200 bg-emerald-50 text-emerald-800"
          )}
        >
          {importNotice}
        </div>
      )}

      <div className="rounded-xl border border-border bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative max-w-md flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by plate, make, model, or unit #…"
              className="w-full rounded-lg border border-input py-2 pl-9 pr-3 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
            />
          </div>
          <label className="inline-flex items-center gap-2 text-sm text-muted-foreground">
            <input
              type="checkbox"
              checked={showInactive}
              onChange={(e) => setShowInactive(e.target.checked)}
              className="rounded border-input text-orange focus:ring-orange"
            />
            Show inactive
          </label>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[960px] text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-canvas/80 text-xs uppercase tracking-wide text-muted-foreground">
                <th className="px-4 py-3 font-semibold">Unit</th>
                <th className="px-4 py-3 font-semibold">Make / Model</th>
                <th className="px-4 py-3 font-semibold">Year</th>
                <th className="px-4 py-3 font-semibold">License Plate</th>
                <th className="px-4 py-3 font-semibold">Insurance Exp.</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                {canManage && (
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                )}
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={canManage ? 7 : 6}
                    className="px-4 py-12 text-center text-muted-foreground"
                  >
                    {vehicles.length === 0 ? (
                      <span className="inline-flex flex-col items-center gap-2">
                        <Car className="h-8 w-8 text-muted-foreground/50" />
                        No vehicles in the fleet yet. Add your first truck or van.
                      </span>
                    ) : (
                      "No vehicles match your search."
                    )}
                  </td>
                </tr>
              ) : (
                filtered.map((vehicle) => {
                  const compliance = getVehicleComplianceStatus(vehicle);

                  return (
                    <tr
                      key={vehicle.id}
                      className="border-b border-border last:border-0 hover:bg-canvas/50"
                    >
                      <td className="px-4 py-3">
                        <div className="font-medium text-navy">{vehicle.unitNumber}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-navy">
                          {[vehicle.make, vehicle.model].filter(Boolean).join(" ") || "—"}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {vehicle.year ?? "—"}
                      </td>
                      <td className="px-4 py-3 font-medium text-navy">
                        {vehicle.licensePlate || "—"}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={cn(
                            isInsuranceExpired(vehicle.insuranceExpiration) &&
                              "font-medium text-destructive",
                            isInsuranceExpiringSoon(vehicle.insuranceExpiration) &&
                              !isInsuranceExpired(vehicle.insuranceExpiration) &&
                              "font-medium text-orange"
                          )}
                        >
                          {formatDate(vehicle.insuranceExpiration)}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={cn(
                            "inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium",
                            compliance.className
                          )}
                        >
                          {compliance.label}
                        </span>
                      </td>
                      {canManage && (
                        <td className="px-4 py-3">
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => openEdit(vehicle)}
                              className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1.5 text-xs font-medium text-navy transition-colors hover:bg-muted"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Edit
                            </button>
                            {vehicle.isActive && (
                              <button
                                type="button"
                                onClick={() => handleDeactivate(vehicle.id)}
                                className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1.5 text-xs font-medium text-destructive transition-colors hover:bg-destructive/5"
                              >
                                Deactivate
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {panelOpen && canManage && (
        <>
          <div
            className="fixed inset-0 z-40 bg-navy/40 backdrop-blur-sm"
            onClick={closePanel}
            aria-hidden
          />
          <div className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <h3 className="text-lg font-semibold text-navy">
                {editingId ? "Edit Vehicle" : "Add Vehicle"}
              </h3>
              <button
                type="button"
                onClick={closePanel}
                className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-navy"
                aria-label="Close panel"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-y-auto">
              <div className="space-y-4 p-5">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="make" className="block text-sm font-medium text-navy">
                      Make <span className="text-destructive">*</span>
                    </label>
                    <input
                      id="make"
                      required
                      value={form.make}
                      onChange={(e) => setForm({ ...form, make: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-input px-3 py-2.5 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                      placeholder="Freightliner"
                    />
                  </div>
                  <div>
                    <label htmlFor="model" className="block text-sm font-medium text-navy">
                      Model <span className="text-destructive">*</span>
                    </label>
                    <input
                      id="model"
                      required
                      value={form.model}
                      onChange={(e) => setForm({ ...form, model: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-input px-3 py-2.5 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                      placeholder="M2 106"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="year" className="block text-sm font-medium text-navy">
                      Year <span className="text-destructive">*</span>
                    </label>
                    <input
                      id="year"
                      type="number"
                      required
                      min={1900}
                      max={2100}
                      value={form.year}
                      onChange={(e) => setForm({ ...form, year: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-input px-3 py-2.5 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                      placeholder="2024"
                    />
                  </div>
                  <div>
                    <label htmlFor="licensePlate" className="block text-sm font-medium text-navy">
                      License Plate <span className="text-destructive">*</span>
                    </label>
                    <input
                      id="licensePlate"
                      required
                      value={form.licensePlate}
                      onChange={(e) =>
                        setForm({ ...form, licensePlate: e.target.value.toUpperCase() })
                      }
                      className="mt-1 w-full rounded-lg border border-input px-3 py-2.5 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                      placeholder="TX-LOG-4421"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="status" className="block text-sm font-medium text-navy">
                    Status <span className="text-destructive">*</span>
                  </label>
                  <select
                    id="status"
                    required
                    value={form.status}
                    onChange={(e) =>
                      setForm({ ...form, status: e.target.value as VehicleStatus })
                    }
                    className="mt-1 w-full rounded-lg border border-input px-3 py-2.5 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                  >
                    {STATUS_OPTIONS.map((status) => (
                      <option key={status} value={status}>
                        {VEHICLE_STATUS_LABELS[status]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="vin" className="block text-sm font-medium text-navy">
                    VIN
                  </label>
                  <input
                    id="vin"
                    value={form.vin}
                    onChange={(e) => setForm({ ...form, vin: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-input px-3 py-2.5 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                    placeholder="Optional"
                  />
                </div>

                <div className="rounded-lg border border-border bg-canvas/60 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Insurance Compliance
                  </p>
                  <div className="mt-3">
                    <label
                      htmlFor="insuranceExpiration"
                      className="block text-sm font-medium text-navy"
                    >
                      Insurance Expiration
                    </label>
                    <input
                      id="insuranceExpiration"
                      type="date"
                      value={form.insuranceExpiration}
                      onChange={(e) =>
                        setForm({ ...form, insuranceExpiration: e.target.value })
                      }
                      className="mt-1 w-full rounded-lg border border-input px-3 py-2.5 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                    />
                  </div>
                </div>

                {error && (
                  <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                    {error}
                  </p>
                )}
              </div>

              <div className="mt-auto flex gap-3 border-t border-border p-5">
                <button
                  type="button"
                  onClick={closePanel}
                  className="flex-1 rounded-lg border border-border px-4 py-2.5 text-sm font-medium text-navy transition-colors hover:bg-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 rounded-lg bg-orange px-4 py-2.5 text-sm font-semibold text-orange-foreground transition-colors hover:bg-orange-hover disabled:opacity-60"
                >
                  {saving ? "Saving…" : editingId ? "Save Changes" : "Add Vehicle"}
                </button>
              </div>
            </form>
          </div>
        </>
      )}
    </div>
  );
}
