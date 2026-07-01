"use client";

import { MapPin, Play, Search, Square, Truck } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { apiClient } from "@/lib/api/client";
import { formatFullName } from "@/lib/employees/types";
import {
  formatVehicleLabel,
  isActiveDispatch,
  ROUTE_STATUS_LABELS,
  ROUTE_STATUS_STYLES,
  type AssignableDriver,
  type AssignableVehicle,
  type DispatchFormValues,
  type DispatchRecord,
} from "@/lib/dispatch/types";
import { formatAppShiftTimeRange } from "@/lib/format/date";
import { toDateTimeLocalValue } from "@/lib/shifts/types";
import { cn } from "@/lib/utils";

type DispatchModuleProps = {
  initialRoutes: DispatchRecord[];
  drivers: AssignableDriver[];
  vehicles: AssignableVehicle[];
  canManage: boolean;
  tenantName: string | null;
};

function defaultDispatchStart(): string {
  const date = new Date();
  date.setHours(8, 0, 0, 0);
  return toDateTimeLocalValue(date);
}

function defaultDispatchEnd(): string {
  const date = new Date();
  date.setHours(17, 0, 0, 0);
  return toDateTimeLocalValue(date);
}

const EMPTY_FORM: DispatchFormValues = {
  origin: "",
  destination: "",
  driverId: "",
  vehicleId: "",
  scheduledStartAt: defaultDispatchStart(),
  scheduledEndAt: defaultDispatchEnd(),
  notes: "",
};

function normalizeRoute(raw: Record<string, unknown>): DispatchRecord {
  const driver = raw.driver as Record<string, unknown> | null | undefined;
  const vehicle = raw.vehicle as Record<string, unknown> | null | undefined;

  return {
    id: raw.id as string,
    tenantId: raw.tenantId as string,
    routeNumber: raw.routeNumber as string,
    origin: raw.origin as string,
    destination: raw.destination as string,
    status: raw.status as DispatchRecord["status"],
    driverId: (raw.driverId as string | null) ?? null,
    vehicleId: (raw.vehicleId as string | null) ?? null,
    notes: (raw.notes as string | null) ?? null,
    scheduledStartAt: raw.scheduledStartAt ? String(raw.scheduledStartAt) : null,
    scheduledEndAt: raw.scheduledEndAt ? String(raw.scheduledEndAt) : null,
    shiftId: (raw.shiftId as string | null) ?? null,
    deployedAt: raw.deployedAt ? String(raw.deployedAt) : null,
    deliveredAt: raw.deliveredAt ? String(raw.deliveredAt) : null,
    createdAt: String(raw.createdAt),
    updatedAt: String(raw.updatedAt),
    driver: driver
      ? {
          id: driver.id as string,
          firstName: driver.firstName as string,
          lastName: driver.lastName as string,
          employeeCode: driver.employeeCode as string,
          licenseExpiration: driver.licenseExpiration
            ? String(driver.licenseExpiration)
            : null,
        }
      : null,
    vehicle: vehicle
      ? {
          id: vehicle.id as string,
          unitNumber: vehicle.unitNumber as string,
          make: (vehicle.make as string | null) ?? null,
          model: (vehicle.model as string | null) ?? null,
          licensePlate: (vehicle.licensePlate as string | null) ?? null,
          insuranceExpiration: vehicle.insuranceExpiration
            ? String(vehicle.insuranceExpiration)
            : null,
        }
      : null,
  };
}

export function DispatchModule({
  initialRoutes,
  drivers,
  vehicles,
  canManage,
  tenantName,
}: DispatchModuleProps) {
  const [routes, setRoutes] = useState(initialRoutes);
  const [search, setSearch] = useState("");
  const [form, setForm] = useState<DispatchFormValues>(EMPTY_FORM);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [actionId, setActionId] = useState<string | null>(null);

  const activeRoutes = useMemo(() => {
    const query = search.trim().toLowerCase();
    return routes.filter((route) => {
      if (!isActiveDispatch(route.status)) return false;
      if (!query) return true;

      const haystack = [
        route.routeNumber,
        route.origin,
        route.destination,
        route.driver
          ? formatFullName(route.driver.firstName, route.driver.lastName)
          : "",
        route.vehicle ? formatVehicleLabel(route.vehicle) : "",
        ROUTE_STATUS_LABELS[route.status],
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(query);
    });
  }, [routes, search]);

  const refreshRoutes = useCallback(async () => {
    const data = await apiClient<Record<string, unknown>[]>("/api/v1/routes");
    setRoutes(data.map(normalizeRoute));
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSaving(true);

    try {
      if (!form.origin.trim() || !form.destination.trim()) {
        setError("Origin and destination are required.");
        return;
      }

      if (!form.scheduledStartAt || !form.scheduledEndAt) {
        setError("Start and end date/time are required.");
        return;
      }

      if (new Date(form.scheduledEndAt) <= new Date(form.scheduledStartAt)) {
        setError("End time must be after start time.");
        return;
      }

      const selectedDriver = drivers.find((driver) => driver.id === form.driverId);
      const selectedVehicle = vehicles.find((vehicle) => vehicle.id === form.vehicleId);

      if (selectedDriver && !selectedDriver.compliant) {
        setError("Selected driver is non-compliant and cannot be assigned.");
        return;
      }

      if (selectedVehicle && !selectedVehicle.compliant) {
        setError("Selected vehicle is non-compliant and cannot be assigned.");
        return;
      }

      await apiClient("/api/v1/routes", {
        method: "POST",
        body: JSON.stringify({
          origin: form.origin.trim(),
          destination: form.destination.trim(),
          driverId: form.driverId || null,
          vehicleId: form.vehicleId || null,
          scheduledStartAt: form.scheduledStartAt,
          scheduledEndAt: form.scheduledEndAt,
          notes: form.notes.trim() || undefined,
          status: "PENDING",
        }),
      });

      setForm({
        ...EMPTY_FORM,
        scheduledStartAt: defaultDispatchStart(),
        scheduledEndAt: defaultDispatchEnd(),
      });
      await refreshRoutes();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create dispatch");
    } finally {
      setSaving(false);
    }
  }

  async function updateRouteStatus(
    id: string,
    status: DispatchRecord["status"]
  ) {
    setActionId(id);
    try {
      await apiClient(`/api/v1/routes/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      await refreshRoutes();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to update dispatch");
    } finally {
      setActionId(null);
    }
  }

  async function updateRouteAssignment(
    id: string,
    patch: { driverId?: string | null; vehicleId?: string | null }
  ) {
    setActionId(id);
    try {
      await apiClient(`/api/v1/routes/${id}`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      await refreshRoutes();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to update assignment");
    } finally {
      setActionId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-navy">
          Dispatch & Routing
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {canManage
            ? `Create dispatches and assign compliant drivers and vehicles${tenantName ? ` for ${tenantName}` : ""}.`
            : `View active dispatches${tenantName ? ` for ${tenantName}` : ""}.`}
        </p>
      </div>

      {canManage && (
        <div className="rounded-xl border border-border bg-white p-6 shadow-sm">
          <div className="mb-4 flex items-center gap-2">
            <MapPin className="h-5 w-5 text-orange" />
            <h3 className="text-lg font-semibold text-navy">Create Dispatch</h3>
          </div>

          <form onSubmit={handleCreate} className="space-y-5">
            <div className="rounded-xl border border-orange/20 bg-orange/5 p-4">
              <p className="text-sm font-semibold text-navy">Dispatch window</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Required — the assigned driver gets this time block on My Schedule
                automatically.
              </p>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="scheduledStartAt"
                    className="mb-1.5 block text-sm font-medium text-navy"
                  >
                    Start date & time
                  </label>
                  <input
                    id="scheduledStartAt"
                    type="datetime-local"
                    required
                    value={form.scheduledStartAt}
                    onChange={(e) =>
                      setForm({ ...form, scheduledStartAt: e.target.value })
                    }
                    className="w-full rounded-lg border border-input bg-white px-3 py-2 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                  />
                </div>
                <div>
                  <label
                    htmlFor="scheduledEndAt"
                    className="mb-1.5 block text-sm font-medium text-navy"
                  >
                    End date & time
                  </label>
                  <input
                    id="scheduledEndAt"
                    type="datetime-local"
                    required
                    value={form.scheduledEndAt}
                    onChange={(e) =>
                      setForm({ ...form, scheduledEndAt: e.target.value })
                    }
                    className="w-full rounded-lg border border-input bg-white px-3 py-2 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
                  />
                </div>
              </div>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
            <div>
              <label htmlFor="origin" className="mb-1.5 block text-sm font-medium text-navy">
                Origin
              </label>
              <input
                id="origin"
                required
                value={form.origin}
                onChange={(e) => setForm({ ...form, origin: e.target.value })}
                placeholder="e.g. Dallas Distribution Center"
                className="w-full rounded-lg border border-input px-3 py-2 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
              />
            </div>

            <div>
              <label
                htmlFor="destination"
                className="mb-1.5 block text-sm font-medium text-navy"
              >
                Destination
              </label>
              <input
                id="destination"
                required
                value={form.destination}
                onChange={(e) => setForm({ ...form, destination: e.target.value })}
                placeholder="e.g. Houston Terminal B"
                className="w-full rounded-lg border border-input px-3 py-2 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
              />
            </div>

            <div>
              <label htmlFor="driverId" className="mb-1.5 block text-sm font-medium text-navy">
                Driver
              </label>
              <select
                id="driverId"
                value={form.driverId}
                onChange={(e) => setForm({ ...form, driverId: e.target.value })}
                className="w-full rounded-lg border border-input px-3 py-2 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
              >
                <option value="">Unassigned</option>
                {drivers.map((driver) => (
                  <option key={driver.id} value={driver.id} disabled={!driver.compliant}>
                    {driver.label}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-muted-foreground">
                Drivers with expired licenses are disabled as Non-Compliant.
              </p>
            </div>

            <div>
              <label htmlFor="vehicleId" className="mb-1.5 block text-sm font-medium text-navy">
                Vehicle
              </label>
              <select
                id="vehicleId"
                value={form.vehicleId}
                onChange={(e) => setForm({ ...form, vehicleId: e.target.value })}
                className="w-full rounded-lg border border-input px-3 py-2 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
              >
                <option value="">Unassigned</option>
                {vehicles.map((vehicle) => (
                  <option key={vehicle.id} value={vehicle.id} disabled={!vehicle.compliant}>
                    {vehicle.label}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-muted-foreground">
                Vehicles with expired insurance are disabled as Non-Compliant.
              </p>
            </div>
            </div>

            <div>
              <label htmlFor="notes" className="mb-1.5 block text-sm font-medium text-navy">
                Notes (optional)
              </label>
              <textarea
                id="notes"
                rows={2}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Special instructions, cargo details, etc."
                className="w-full rounded-lg border border-input px-3 py-2 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
              />
            </div>

            {error && <p className="text-sm text-destructive">{error}</p>}

            <div>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-orange px-4 py-2.5 text-sm font-semibold text-orange-foreground transition-colors hover:bg-orange-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange focus-visible:ring-offset-2 disabled:opacity-60"
              >
                <Truck className="h-4 w-4" />
                {saving ? "Creating…" : "Create Dispatch"}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="rounded-xl border border-border bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="text-lg font-semibold text-navy">Active Dispatches</h3>
          <div className="relative max-w-md flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search routes, drivers, vehicles…"
              className="w-full rounded-lg border border-input py-2 pl-9 pr-3 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[960px] text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-canvas/80 text-xs uppercase tracking-wide text-muted-foreground">
                <th className="px-4 py-3 font-semibold">Route</th>
                <th className="px-4 py-3 font-semibold">Scheduled</th>
                <th className="px-4 py-3 font-semibold">Origin</th>
                <th className="px-4 py-3 font-semibold">Destination</th>
                <th className="px-4 py-3 font-semibold">Driver</th>
                <th className="px-4 py-3 font-semibold">Vehicle</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                {canManage && <th className="px-4 py-3 font-semibold text-right">Actions</th>}
              </tr>
            </thead>
            <tbody>
              {activeRoutes.length === 0 ? (
                <tr>
                  <td
                    colSpan={canManage ? 8 : 7}
                    className="px-4 py-10 text-center text-muted-foreground"
                  >
                    No active dispatches. Create a route to get started.
                  </td>
                </tr>
              ) : (
                activeRoutes.map((route) => {
                  const canDeploy =
                    route.status === "PENDING" && route.driverId && route.vehicleId;
                  const isBusy = actionId === route.id;

                  return (
                    <tr
                      key={route.id}
                      className="border-b border-border last:border-0 hover:bg-canvas/50"
                    >
                      <td className="px-4 py-3 font-medium text-navy">
                        {route.routeNumber}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {route.scheduledStartAt && route.scheduledEndAt
                          ? formatAppShiftTimeRange(
                              route.scheduledStartAt,
                              route.scheduledEndAt
                            )
                          : "—"}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{route.origin}</td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {route.destination}
                      </td>
                      <td className="px-4 py-3">
                        {canManage && route.status !== "DELIVERED" && route.status !== "CANCELLED" ? (
                          <select
                            value={route.driverId ?? ""}
                            disabled={isBusy}
                            onChange={(e) =>
                              void updateRouteAssignment(route.id, {
                                driverId: e.target.value || null,
                              })
                            }
                            className="w-full min-w-[9rem] rounded-md border border-input px-2 py-1.5 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20 disabled:opacity-60"
                          >
                            <option value="">Unassigned</option>
                            {drivers.map((driver) => (
                              <option key={driver.id} value={driver.id} disabled={!driver.compliant}>
                                {driver.label}
                              </option>
                            ))}
                          </select>
                        ) : route.driver ? (
                          formatFullName(route.driver.firstName, route.driver.lastName)
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {canManage && route.status !== "DELIVERED" && route.status !== "CANCELLED" ? (
                          <select
                            value={route.vehicleId ?? ""}
                            disabled={isBusy}
                            onChange={(e) =>
                              void updateRouteAssignment(route.id, {
                                vehicleId: e.target.value || null,
                              })
                            }
                            className="w-full min-w-[9rem] rounded-md border border-input px-2 py-1.5 text-sm outline-none focus:border-orange focus:ring-2 focus:ring-orange/20 disabled:opacity-60"
                          >
                            <option value="">Unassigned</option>
                            {vehicles.map((vehicle) => (
                              <option key={vehicle.id} value={vehicle.id} disabled={!vehicle.compliant}>
                                {vehicle.label}
                              </option>
                            ))}
                          </select>
                        ) : route.vehicle ? (
                          formatVehicleLabel(route.vehicle)
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={cn(
                            "inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium",
                            ROUTE_STATUS_STYLES[route.status]
                          )}
                        >
                          {ROUTE_STATUS_LABELS[route.status]}
                        </span>
                      </td>
                      {canManage && (
                        <td className="px-4 py-3">
                          <div className="flex justify-end gap-2">
                            {canDeploy && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => updateRouteStatus(route.id, "EN_ROUTE")}
                                className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-800 transition-colors hover:bg-blue-100 disabled:opacity-60"
                              >
                                <Play className="h-3 w-3" />
                                Deploy
                              </button>
                            )}
                            {route.status === "EN_ROUTE" && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => updateRouteStatus(route.id, "DELIVERED")}
                                className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800 transition-colors hover:bg-emerald-100 disabled:opacity-60"
                              >
                                Delivered
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => updateRouteStatus(route.id, "CANCELLED")}
                              className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted disabled:opacity-60"
                            >
                              <Square className="h-3 w-3" />
                              Cancel
                            </button>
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
    </div>
  );
}
