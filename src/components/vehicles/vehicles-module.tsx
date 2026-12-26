"use client";

import { Car, Download, Layers, Pencil, Plus, Printer, Search, Upload, Wrench, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FleetMaintenancePanel } from "@/components/vehicles/fleet-maintenance-panel";
import { FleetSetupPanel } from "@/components/vehicles/fleet-setup-panel";
import { apiClient, ApiClientError } from "@/lib/api/client";
import {
  isAmazonFleetRosterFile,
  isOlogFleetTemplateCsv,
  uploadAmazonFleetRoster,
} from "@/lib/amazon-imports/upload-fleet-roster";
import {
  formatDate,
  getVehicleComplianceStatus,
  isInsuranceExpired,
  isInsuranceExpiringSoon,
  serializeVehicle,
  statusNeedsReason,
  VEHICLE_STATUS_LABELS,
  VEHICLE_STATUS_OPTIONS,
  vehicleToFormValues,
  type VehicleFormValues,
  type VehicleRecord,
  type VehicleStatus,
} from "@/lib/vehicles/types";
import type { VehicleStatusHistoryRecord } from "@/lib/vehicles/status-history";
import { cn } from "@/lib/utils";
import { isValidVin, normalizeVin } from "@/lib/vehicles/scan";
import { downloadVehicleImportTemplate } from "@/lib/import/download-template";

type VehiclesModuleProps = {
  initialVehicles: VehicleRecord[];
  canManage: boolean;
  tenantName: string | null;
};

const EMPTY_FORM: VehicleFormValues = {
  unitNumber: "",
  make: "",
  model: "",
  year: "",
  licensePlate: "",
  status: "ACTIVE",
  statusReason: "",
  statusStartAt: "",
  statusEndAt: "",
  onboardedAt: "",
  offboardedAt: "",
  inServiceAt: "",
  vendorName: "",
  insuranceExpiration: "",
  vin: "",
  maintenanceProfileId: "",
  miles: "",
};

function normalizeVehicle(raw: Record<string, unknown>): VehicleRecord {
  return serializeVehicle({
    id: raw.id as string,
    tenantId: raw.tenantId as string,
    unitNumber: raw.unitNumber as string,
    make: (raw.make as string | null) ?? null,
    model: (raw.model as string | null) ?? null,
    year: (raw.year as number | null) ?? null,
    licensePlate: (raw.licensePlate as string | null) ?? null,
    vin: (raw.vin as string) || "",
    status: raw.status as VehicleStatus,
    statusReason: (raw.statusReason as string | null) ?? null,
    statusStartAt: raw.statusStartAt ? new Date(raw.statusStartAt as string) : null,
    statusEndAt: raw.statusEndAt ? new Date(raw.statusEndAt as string) : null,
    onboardedAt: raw.onboardedAt ? new Date(raw.onboardedAt as string) : null,
    offboardedAt: raw.offboardedAt ? new Date(raw.offboardedAt as string) : null,
    vendorName: (raw.vendorName as string | null) ?? null,
    insuranceExpiration: raw.insuranceExpiration
      ? new Date(raw.insuranceExpiration as string)
      : null,
    currentMileage: (raw.currentMileage as number | null) ?? null,
    baselineMileage: (raw.baselineMileage as number | null) ?? null,
    baselineMileageAt: raw.baselineMileageAt
      ? new Date(raw.baselineMileageAt as string)
      : null,
    lastMileageAt: raw.lastMileageAt ? new Date(raw.lastMileageAt as string) : null,
    inServiceAt: raw.inServiceAt ? new Date(raw.inServiceAt as string) : null,
    maintenanceProfileId: (raw.maintenanceProfileId as string | null) ?? null,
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
  const router = useRouter();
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
  const [statusHistory, setStatusHistory] = useState<VehicleStatusHistoryRecord[]>(
    []
  );
  const csvInputRef = useRef<HTMLInputElement>(null);
  const [vehicleQr, setVehicleQr] = useState<{
    dataUrl: string;
    payload: string;
    unitNumber: string;
  } | null>(null);
  const [saveNotice, setSaveNotice] = useState("");
  const [activeTab, setActiveTab] = useState<"registry" | "maintenance" | "setup">("registry");
  const [maintenanceProfiles, setMaintenanceProfiles] = useState<
    Array<{ id: string; name: string }>
  >([]);

  const editingVehicle = useMemo(
    () => (editingId ? vehicles.find((vehicle) => vehicle.id === editingId) ?? null : null),
    [editingId, vehicles]
  );
  const mileageLocked = editingVehicle?.baselineMileage != null;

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
        vehicle.vendorName ?? "",
        vehicle.statusReason ?? "",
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

  const loadMaintenanceProfiles = useCallback(async () => {
    try {
      const profiles = await apiClient<Array<{ id: string; name: string; isActive: boolean }>>(
        "/api/v1/fleet/maintenance-profiles"
      );
      setMaintenanceProfiles(
        profiles.filter((profile) => profile.isActive).map((p) => ({ id: p.id, name: p.name }))
      );
    } catch {
      setMaintenanceProfiles([]);
    }
  }, []);

  useEffect(() => {
    void loadMaintenanceProfiles();
  }, [loadMaintenanceProfiles]);

  useEffect(() => {
    if (activeTab === "registry" && canManage) {
      void loadMaintenanceProfiles();
    }
  }, [activeTab, canManage, loadMaintenanceProfiles]);

  function openCreate() {
    void loadMaintenanceProfiles();
    setEditingId(null);
    setForm(EMPTY_FORM);
    setStatusHistory([]);
    setVehicleQr(null);
    setError("");
    setPanelOpen(true);
  }

  function openEdit(vehicle: VehicleRecord) {
    void loadMaintenanceProfiles();
    setEditingId(vehicle.id);
    setForm(vehicleToFormValues(vehicle));
    setStatusHistory([]);
    setVehicleQr(null);
    setError("");
    setPanelOpen(true);
    void apiClient<{ dataUrl: string; payload: string; unitNumber: string }>(
      `/api/v1/vehicles/${vehicle.id}/qr`
    )
      .then((data) => setVehicleQr(data))
      .catch(() => setVehicleQr(null));
    void apiClient<VehicleStatusHistoryRecord[]>(
      `/api/v1/vehicles/${vehicle.id}/status-history`
    )
      .then((rows) => setStatusHistory(rows))
      .catch(() => setStatusHistory([]));
  }

  function closePanel() {
    setPanelOpen(false);
    setEditingId(null);
    setForm(EMPTY_FORM);
    setStatusHistory([]);
    setVehicleQr(null);
    setSaveNotice("");
    setError("");
  }

  async function loadVehicleQr(vehicleId: string) {
    const data = await apiClient<{ dataUrl: string; payload: string; unitNumber: string }>(
      `/api/v1/vehicles/${vehicleId}/qr`
    );
    setVehicleQr(data);
    return data;
  }

  function printVehicleQrSticker() {
    if (!vehicleQr) return;

    const popup = window.open("", "_blank", "noopener,noreferrer,width=420,height=560");
    if (!popup) {
      setError("Allow pop-ups to print the QR sticker.");
      return;
    }

    popup.document.write(`<!DOCTYPE html>
<html>
  <head>
    <title>Unit ${vehicleQr.unitNumber} — Inspection QR</title>
    <style>
      body { font-family: Arial, sans-serif; text-align: center; margin: 0; padding: 24px; }
      h1 { font-size: 22px; margin: 0 0 8px; }
      p { margin: 0 0 16px; color: #444; }
      img { width: 280px; height: 280px; }
      .hint { font-size: 11px; color: #666; margin-top: 12px; }
      button { margin-top: 16px; padding: 10px 18px; font-size: 14px; cursor: pointer; }
      @media print { button { display: none; } }
    </style>
  </head>
  <body>
    <h1>Unit ${vehicleQr.unitNumber}</h1>
    <p>Scan for vehicle inspection</p>
    <img src="${vehicleQr.dataUrl}" alt="Vehicle inspection QR code" />
    <p class="hint">Place this sticker inside the cab or on the key ring.</p>
    <button type="button" onclick="window.print()">Print sticker</button>
  </body>
</html>`);
    popup.document.close();
    popup.focus();
  }

  function downloadVehicleQrSticker() {
    if (!vehicleQr) return;

    const link = document.createElement("a");
    link.href = vehicleQr.dataUrl;
    link.download = `vehicle-${vehicleQr.unitNumber}-inspection-qr.png`;
    link.click();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSaveNotice("");

    const normalizedVin = normalizeVin(form.vin);
    if (!isValidVin(normalizedVin)) {
      setError("Enter a valid 17-character VIN so drivers can scan it during inspections.");
      return;
    }

    const unitCode = form.unitNumber.trim();
    if (!editingId) {
      if (!/^[A-Za-z0-9]{1,6}$/i.test(unitCode)) {
        setError("Vehicle ID must be 1–6 letters or numbers (e.g. OLOG1, OLOG2).");
        return;
      }
    } else if (
      unitCode !== editingVehicle?.unitNumber &&
      !/^[A-Za-z0-9]{1,6}$/i.test(unitCode)
    ) {
      setError("Vehicle ID must be 1–6 letters or numbers (e.g. OLOG1, OLOG2).");
      return;
    }

    const parsedMiles = form.miles.trim() ? Number.parseInt(form.miles, 10) : undefined;
    if (form.miles.trim() && (parsedMiles == null || Number.isNaN(parsedMiles) || parsedMiles < 0)) {
      setError("Enter a valid whole number for miles.");
      return;
    }

    if (!editingId && parsedMiles == null) {
      setError("Enter the odometer miles when the vehicle was received.");
      return;
    }

    if (!form.statusReason.trim()) {
      setError("Enter a note explaining this vehicle state.");
      return;
    }

    if (statusNeedsReason(form.status) && !form.statusStartAt) {
      setError("Enter the status start date.");
      return;
    }

    setSaving(true);

    try {
      const payload = {
        unitNumber: unitCode || undefined,
        make: form.make,
        model: form.model,
        year: Number(form.year),
        licensePlate: form.licensePlate,
        status: form.status,
        statusReason: form.statusReason.trim(),
        statusStartAt: form.statusStartAt || "",
        statusEndAt: form.statusEndAt || "",
        onboardedAt: form.onboardedAt || "",
        offboardedAt: form.offboardedAt || "",
        inServiceAt: form.inServiceAt || "",
        vendorName: form.vendorName.trim() || "",
        insuranceExpiration: form.insuranceExpiration || undefined,
        vin: normalizedVin,
        maintenanceProfileId: form.maintenanceProfileId || null,
        ...(parsedMiles != null && !mileageLocked ? { baselineMileage: parsedMiles } : {}),
      };

      if (editingId) {
        await apiClient(`/api/v1/vehicles/${editingId}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        await refreshVehicles();
        await loadVehicleQr(editingId);
        setSaveNotice("Vehicle saved. Print the QR sticker below for driver scans.");
      } else {
        const created = await apiClient<Record<string, unknown>>("/api/v1/vehicles", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        const record = normalizeVehicle(created);
        await refreshVehicles();
        setEditingId(record.id);
        setForm(vehicleToFormValues(record));
        await loadVehicleQr(record.id);
        setSaveNotice("Vehicle created. Print the QR sticker below and place it on the vehicle.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save vehicle");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeactivate(id: string) {
    const note = window.prompt(
      "Enter a note for deactivating this vehicle (out of service):",
      "Vehicle deactivated / sold / returned"
    );
    if (note == null) return;
    if (!note.trim()) {
      alert("A note is required when deactivating a vehicle.");
      return;
    }

    try {
      await apiClient(`/api/v1/vehicles/${id}`, {
        method: "DELETE",
        body: JSON.stringify({ note: note.trim() }),
      });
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

    setImporting(true);
    setImportNotice(null);

    try {
      if (isAmazonFleetRosterFile(file)) {
        const saved = await uploadAmazonFleetRoster(file);
        setImportNotice(
          `${saved.summary || "Amazon van roster saved."} Open Vans and assets to review the Amazon mirror.`
        );
        router.refresh();
        return;
      }

      if (!isOlogFleetTemplateCsv(file)) {
        setImportNotice(
          "Use the OLOG fleet CSV template for Fleet Registry, or Amazon VehiclesData (.xlsx) for Vans and assets."
        );
        return;
      }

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
      let message = err instanceof Error ? err.message : "Import failed";
      if (err instanceof ApiClientError && Array.isArray(err.details)) {
        const sample = err.details
          .slice(0, 3)
          .map((row) =>
            row && typeof row === "object" && "message" in row
              ? `Row ${(row as { rowNumber?: number }).rowNumber}: ${(row as { message: string }).message}`
              : ""
          )
          .filter(Boolean)
          .join(" ");
        if (sample) message = `${message} ${sample}`;
      }
      setImportNotice(message);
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
          {canManage && (
            <p className="mt-2 text-xs text-muted-foreground">
              Import accepts the OLOG fleet CSV for this registry, or Amazon VehiclesData (.xlsx) for
              Vans and assets.
            </p>
          )}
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
              accept=".csv,text/csv,.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="hidden"
              onChange={handleCsvSelected}
            />
            <button
              type="button"
              onClick={() => downloadVehicleImportTemplate()}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-navy/20 bg-white px-4 py-2.5 text-sm font-semibold text-navy transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange focus-visible:ring-offset-2"
            >
              <Download className="h-4 w-4" />
              Download Excel template
            </button>
            <button
              type="button"
              onClick={openCsvPicker}
              disabled={importing}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-navy/20 bg-white px-4 py-2.5 text-sm font-semibold text-navy transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange focus-visible:ring-offset-2 disabled:opacity-60"
            >
              <Upload className="h-4 w-4" />
              {importing ? "Importing…" : "Import roster"}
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

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveTab("registry")}
          className={cn(
            "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors",
            activeTab === "registry"
              ? "bg-navy text-white"
              : "border border-border bg-white text-navy hover:bg-muted"
          )}
        >
          <Car className="h-4 w-4" />
          Registry
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("maintenance")}
          className={cn(
            "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors",
            activeTab === "maintenance"
              ? "bg-navy text-white"
              : "border border-border bg-white text-navy hover:bg-muted"
          )}
        >
          <Wrench className="h-4 w-4" />
          Maintenance & Review
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("setup")}
          className={cn(
            "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors",
            activeTab === "setup"
              ? "bg-navy text-white"
              : "border border-border bg-white text-navy hover:bg-muted"
          )}
        >
          <Layers className="h-4 w-4" />
          Profiles & Master List
        </button>
      </div>

      {activeTab === "setup" ? (
        <FleetSetupPanel canManage={canManage} />
      ) : activeTab === "maintenance" ? (
        <FleetMaintenancePanel
          vehicles={vehicles}
          canManage={canManage}
          onVehiclesChanged={refreshVehicles}
        />
      ) : (
        <>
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
          <table className="w-full min-w-[1100px] text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-canvas/80 text-xs uppercase tracking-wide text-muted-foreground">
                <th className="px-4 py-3 font-semibold">Vehicle ID</th>
                <th className="px-4 py-3 font-semibold">Make / Model</th>
                <th className="px-4 py-3 font-semibold">Year</th>
                <th className="px-4 py-3 font-semibold">License Plate</th>
                <th className="px-4 py-3 font-semibold">VIN</th>
                <th className="px-4 py-3 font-semibold">Inspection</th>
                <th className="px-4 py-3 font-semibold">Insurance Exp.</th>
                <th className="px-4 py-3 font-semibold">Vendor</th>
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
                    colSpan={canManage ? 10 : 9}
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
                      <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                        {vehicle.vin || "—"}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={cn(
                            "inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium",
                            vehicle.vin && isValidVin(vehicle.vin)
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-amber-50 text-amber-800"
                          )}
                        >
                          {vehicle.vin && isValidVin(vehicle.vin) ? "QR + VIN ready" : "Add VIN"}
                        </span>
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
                      <td className="px-4 py-3 text-muted-foreground">
                        {vehicle.vendorName || "—"}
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
                        {vehicle.statusReason ? (
                          <p className="mt-1 max-w-[12rem] truncate text-xs text-muted-foreground">
                            {vehicle.statusReason}
                          </p>
                        ) : null}
                        {(vehicle.onboardedAt || vehicle.offboardedAt) && (
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            {vehicle.onboardedAt
                              ? `On ${formatDate(vehicle.onboardedAt)}`
                              : null}
                            {vehicle.onboardedAt && vehicle.offboardedAt ? " · " : null}
                            {vehicle.offboardedAt
                              ? `Off ${formatDate(vehicle.offboardedAt)}`
                              : null}
                          </p>
                        )}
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
                <div>
                  <label htmlFor="unitNumber" className="block text-sm font-medium text-navy">
                    Vehicle ID <span className="text-destructive">*</span>
                  </label>
                  <input
                    id="unitNumber"
                    required
                    maxLength={
                      form.unitNumber.length > 6 ? form.unitNumber.length : 6
                    }
                    title="1–6 letters or numbers (e.g. OLOG1, OLOG2)"
                    value={form.unitNumber}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        unitNumber: e.target.value.replace(/[^A-Za-z0-9]/g, "").slice(0, 6),
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-input px-3 py-2.5 font-mono text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                    placeholder="e.g. OLOG1, OLOG2"
                  />
                  <p className="mt-1 text-xs text-muted-foreground">
                    Fleet label (OLOG1…). Can be reused after a vehicle is deactivated or
                    sold — VIN keeps the old record.
                    {editingVehicle &&
                    !/^[A-Za-z0-9]{1,6}$/i.test(editingVehicle.unitNumber)
                      ? " Replace the old unit ID with a short one when ready."
                      : ""}
                  </p>
                </div>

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
                    {VEHICLE_STATUS_OPTIONS.map((status) => (
                      <option key={status} value={status}>
                        {VEHICLE_STATUS_LABELS[status]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="statusReason" className="block text-sm font-medium text-navy">
                    State change note <span className="text-destructive">*</span>
                  </label>
                  <textarea
                    id="statusReason"
                    required
                    rows={2}
                    value={form.statusReason}
                    onChange={(e) => setForm({ ...form, statusReason: e.target.value })}
                    placeholder="Explain this state (new vehicle, operational, grounded, etc.)"
                    className="mt-1 w-full rounded-lg border border-input px-3 py-2.5 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                  />
                </div>

                {statusNeedsReason(form.status) ? (
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="statusStartAt" className="block text-sm font-medium text-navy">
                        Status start date <span className="text-destructive">*</span>
                      </label>
                      <input
                        id="statusStartAt"
                        type="date"
                        required
                        value={form.statusStartAt}
                        onChange={(e) => setForm({ ...form, statusStartAt: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-input px-3 py-2.5 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                      />
                    </div>
                    <div>
                      <label htmlFor="statusEndAt" className="block text-sm font-medium text-navy">
                        Status end date
                      </label>
                      <input
                        id="statusEndAt"
                        type="date"
                        value={form.statusEndAt}
                        onChange={(e) => setForm({ ...form, statusEndAt: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-input px-3 py-2.5 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                      />
                    </div>
                  </div>
                ) : null}

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="onboardedAt" className="block text-sm font-medium text-navy">
                      Received / onboard date
                    </label>
                    <input
                      id="onboardedAt"
                      type="date"
                      value={form.onboardedAt}
                      onChange={(e) => setForm({ ...form, onboardedAt: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-input px-3 py-2.5 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                    />
                  </div>
                  <div>
                    <label htmlFor="inServiceAt" className="block text-sm font-medium text-navy">
                      In-service date
                    </label>
                    <input
                      id="inServiceAt"
                      type="date"
                      value={form.inServiceAt}
                      onChange={(e) => setForm({ ...form, inServiceAt: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-input px-3 py-2.5 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="offboardedAt" className="block text-sm font-medium text-navy">
                    Out-of-service / offboard date
                  </label>
                  <input
                    id="offboardedAt"
                    type="date"
                    value={form.offboardedAt}
                    onChange={(e) => setForm({ ...form, offboardedAt: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-input px-3 py-2.5 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                  />
                </div>

                {editingId && statusHistory.length > 0 ? (
                  <div className="rounded-lg border border-border bg-canvas/40 p-3">
                    <p className="text-sm font-semibold text-navy">State history</p>
                    <ul className="mt-2 max-h-40 space-y-2 overflow-y-auto">
                      {statusHistory.map((row) => (
                        <li
                          key={row.id}
                          className="rounded-md border border-border bg-white px-2.5 py-2 text-xs"
                        >
                          <p className="font-medium text-navy">
                            {row.statusLabel}{" "}
                            <span className="font-normal text-muted-foreground">
                              · {formatDate(row.startedAt)}
                              {row.endedAt ? ` → ${formatDate(row.endedAt)}` : " → current"}
                            </span>
                          </p>
                          <p className="mt-0.5 text-muted-foreground">{row.note}</p>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                <div>
                  <label htmlFor="vendorName" className="block text-sm font-medium text-navy">
                    Vendor name
                  </label>
                  <input
                    id="vendorName"
                    value={form.vendorName}
                    onChange={(e) => setForm({ ...form, vendorName: e.target.value })}
                    placeholder="e.g. Penske, Ryder, Enterprise"
                    className="mt-1 w-full rounded-lg border border-input px-3 py-2.5 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                  />
                </div>

                <div>
                  <label htmlFor="vin" className="block text-sm font-medium text-navy">
                    VIN <span className="text-destructive">*</span>
                  </label>
                  <input
                    id="vin"
                    required
                    minLength={17}
                    maxLength={17}
                    value={form.vin}
                    onChange={(e) => setForm({ ...form, vin: e.target.value.toUpperCase() })}
                    className="mt-1 w-full rounded-lg border border-input px-3 py-2.5 font-mono text-sm uppercase outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                    placeholder="17-character VIN"
                  />
                  <p className="mt-1 text-xs text-muted-foreground">
                    Permanent fleet key. Required for inspection scans and keeps history when
                    an OLOG# is reused on a new vehicle.
                  </p>
                </div>

                {saveNotice ? (
                  <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                    {saveNotice}
                  </p>
                ) : null}

                {editingId && vehicleQr ? (
                  <div className="rounded-lg border border-border bg-white p-4 text-center">
                    <p className="text-sm font-medium text-navy">Inspection QR sticker</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Print and place on Unit {vehicleQr.unitNumber} for driver QR scans.
                    </p>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={vehicleQr.dataUrl}
                      alt={`QR code for vehicle ${vehicleQr.unitNumber}`}
                      className="mx-auto mt-3 h-44 w-44"
                    />
                    <div className="mt-4 flex flex-wrap justify-center gap-2">
                      <button
                        type="button"
                        onClick={printVehicleQrSticker}
                        className="inline-flex items-center gap-2 rounded-lg bg-navy px-3 py-2 text-sm font-semibold text-white hover:bg-navy/90"
                      >
                        <Printer className="h-4 w-4" />
                        Print sticker
                      </button>
                      <button
                        type="button"
                        onClick={downloadVehicleQrSticker}
                        className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-semibold text-navy hover:bg-muted"
                      >
                        <Download className="h-4 w-4" />
                        Download PNG
                      </button>
                    </div>
                    <p className="mt-2 break-all font-mono text-[10px] text-muted-foreground">
                      {vehicleQr.payload}
                    </p>
                  </div>
                ) : null}

                <div className="rounded-lg border border-border bg-canvas/60 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Vehicle Intake
                  </p>
                  <div className="mt-3">
                    <label htmlFor="miles" className="block text-sm font-medium text-navy">
                      Miles {!mileageLocked && !editingId ? <span className="text-destructive">*</span> : null}
                    </label>
                    <input
                      id="miles"
                      type="number"
                      min={0}
                      step={1}
                      value={form.miles}
                      onChange={(e) => setForm({ ...form, miles: e.target.value })}
                      readOnly={mileageLocked}
                      className={cn(
                        "mt-1 w-full rounded-lg border border-input px-3 py-2.5 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20",
                        mileageLocked && "bg-muted text-muted-foreground"
                      )}
                      placeholder="e.g. 45230"
                    />
                    <p className="mt-2 text-xs text-muted-foreground">
                      {mileageLocked
                        ? "Baseline mileage is locked after the vehicle is received."
                        : "Odometer reading when the vehicle was received. Used as the baseline for maintenance tracking."}
                    </p>
                  </div>
                </div>

                <div className="rounded-lg border border-border bg-canvas/60 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Maintenance Profile
                  </p>
                  <div className="mt-3">
                    <label
                      htmlFor="maintenanceProfileId"
                      className="block text-sm font-medium text-navy"
                    >
                      PM Profile
                    </label>
                    <select
                      id="maintenanceProfileId"
                      value={form.maintenanceProfileId}
                      onChange={(e) =>
                        setForm({ ...form, maintenanceProfileId: e.target.value })
                      }
                      className="mt-1 w-full rounded-lg border border-input px-3 py-2.5 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                    >
                      <option value="">No profile assigned</option>
                      {maintenanceProfiles.map((profile) => (
                        <option key={profile.id} value={profile.id}>
                          {profile.name}
                        </option>
                      ))}
                    </select>
                    <p className="mt-2 text-xs text-muted-foreground">
                      Assign a custom PM profile (Ford, Ram, Mercedes, etc.) built under Profiles &
                      Master List.
                    </p>
                  </div>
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
        </>
      )}
    </div>
  );
}
