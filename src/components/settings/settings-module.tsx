"use client";

import { MapPin, Pencil, Plus, Settings2, Shield, X, CalendarDays, Plug, Landmark, LayoutGrid, ListOrdered } from "lucide-react";
import { useCallback, useState } from "react";
import { apiClient } from "@/lib/api/client";
import {
  locationToFormValues,
  serializeLocation,
  type LocationFormValues,
  type LocationRecord,
} from "@/lib/locations/types";
import {
  CLOCK_IN_RADIUS_PRESETS,
  type TenantSettingsRecord,
} from "@/lib/tenant-settings/types";
import { cn } from "@/lib/utils";
import { PayrollSettingsPanel } from "@/components/settings/payroll-settings-panel";
import { HolidaysSettingsPanel } from "@/components/settings/holidays-settings-panel";
import { WebhooksSettingsPanel } from "@/components/settings/webhooks-settings-panel";
import { SecurityProfilesSettingsPanel } from "@/components/settings/security-profiles-settings-panel";
import { ModulesSettingsPanel } from "@/components/settings/modules-settings-panel";
import { NavigationSettingsPanel } from "@/components/settings/navigation-settings-panel";
import type { CompanyHolidayRecord } from "@/lib/holidays/types";
import type { PayrollExportLogRecord } from "@/lib/payroll/integration";
import type { WebhookEndpointRecord } from "@/lib/webhooks/types";

type SettingsModuleProps = {
  initialSettings: TenantSettingsRecord;
  initialLocations: LocationRecord[];
  initialHolidays: CompanyHolidayRecord[];
  initialWebhooks: WebhookEndpointRecord[];
  initialPayrollExportLogs: PayrollExportLogRecord[];
  tenantName: string | null;
  initialTab?: string | null;
  pageTitle?: string;
  pageDescription?: string;
};

type TabId =
  | "modules"
  | "navigation"
  | "policies"
  | "holidays"
  | "payroll"
  | "webhooks"
  | "locations"
  | "security";

const SETTINGS_TABS: TabId[] = [
  "modules",
  "navigation",
  "policies",
  "holidays",
  "payroll",
  "webhooks",
  "locations",
  "security",
];

function resolveSettingsTab(value: string | null): TabId {
  if (value && SETTINGS_TABS.includes(value as TabId)) {
    return value as TabId;
  }
  return "policies";
}

const EMPTY_LOCATION: LocationFormValues = {
  name: "",
  address: "",
  latitude: "",
  longitude: "",
  geofenceRadiusMeters: "",
  isActive: true,
};

function normalizeLocation(raw: Record<string, unknown>): LocationRecord {
  return serializeLocation({
    id: raw.id as string,
    tenantId: raw.tenantId as string,
    name: raw.name as string,
    address: (raw.address as string | null) ?? null,
    latitude: (raw.latitude as number | null) ?? null,
    longitude: (raw.longitude as number | null) ?? null,
    geofenceRadiusMeters: (raw.geofenceRadiusMeters as number | null) ?? null,
    isActive: raw.isActive as boolean,
    createdAt: new Date(raw.createdAt as string),
    updatedAt: new Date(raw.updatedAt as string),
  });
}

export function SettingsModule({
  initialSettings,
  initialLocations,
  initialHolidays,
  initialWebhooks,
  initialPayrollExportLogs,
  tenantName,
  initialTab,
  pageTitle = "Company Settings",
  pageDescription,
}: SettingsModuleProps) {
  const [tab, setTab] = useState<TabId>(() => resolveSettingsTab(initialTab ?? null));
  const [settings, setSettings] = useState(initialSettings);
  const [locations, setLocations] = useState(initialLocations);
  const [clockInRadius, setClockInRadius] = useState(settings.clockInRadius);
  const [allowMobileClockIn, setAllowMobileClockIn] = useState(
    settings.allowMobileClockIn
  );
  const [blockOutOfBounds, setBlockOutOfBounds] = useState(
    settings.blockOutOfBounds
  );
  const [liveGpsEnabled, setLiveGpsEnabled] = useState(settings.liveGpsEnabled);
  const [timesheetAutoApprove, setTimesheetAutoApprove] = useState(
    settings.timesheetAutoApprove
  );
  const [ssoGoogleEnabled, setSsoGoogleEnabled] = useState(settings.ssoGoogleEnabled);
  const [ssoMicrosoftEnabled, setSsoMicrosoftEnabled] = useState(
    settings.ssoMicrosoftEnabled
  );
  const [requireOnboardingComplete, setRequireOnboardingComplete] = useState(
    settings.requireOnboardingComplete ?? false
  );
  const [requireSchedulePublish, setRequireSchedulePublish] = useState(
    settings.requireSchedulePublish ?? true
  );
  const [holidayPayMultiplier, setHolidayPayMultiplier] = useState(
    String(settings.holidayPayMultiplier)
  );
  const [policySaving, setPolicySaving] = useState(false);
  const [policyMessage, setPolicyMessage] = useState("");
  const [policyError, setPolicyError] = useState("");

  const [panelOpen, setPanelOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [locationForm, setLocationForm] = useState<LocationFormValues>(EMPTY_LOCATION);
  const [locationError, setLocationError] = useState("");
  const [locationSaving, setLocationSaving] = useState(false);

  const refreshLocations = useCallback(async () => {
    const data = await apiClient<Record<string, unknown>[]>("/api/v1/locations");
    setLocations(data.map(normalizeLocation));
  }, []);

  async function savePolicies(e: React.FormEvent) {
    e.preventDefault();
    setPolicySaving(true);
    setPolicyError("");
    setPolicyMessage("");

    try {
      const updated = await apiClient<TenantSettingsRecord>(
        "/api/v1/tenant-settings",
        {
          method: "PATCH",
          body: JSON.stringify({
            clockInRadius,
            allowMobileClockIn,
            blockOutOfBounds,
            liveGpsEnabled,
            timesheetAutoApprove,
            ssoGoogleEnabled,
            ssoMicrosoftEnabled,
            requireOnboardingComplete,
            requireSchedulePublish,
            holidayPayMultiplier: Number(holidayPayMultiplier),
          }),
        }
      );
      setSettings(updated);
      setRequireOnboardingComplete(updated.requireOnboardingComplete ?? false);
      setRequireSchedulePublish(updated.requireSchedulePublish ?? true);
      setPolicyMessage("Company policies saved.");
    } catch (err) {
      setPolicyError(err instanceof Error ? err.message : "Failed to save policies.");
    } finally {
      setPolicySaving(false);
    }
  }

  function openCreateLocation() {
    setEditingId(null);
    setLocationForm(EMPTY_LOCATION);
    setLocationError("");
    setPanelOpen(true);
  }

  function openEditLocation(location: LocationRecord) {
    setEditingId(location.id);
    setLocationForm(locationToFormValues(location));
    setLocationError("");
    setPanelOpen(true);
  }

  function closeLocationPanel() {
    setPanelOpen(false);
    setEditingId(null);
    setLocationForm(EMPTY_LOCATION);
    setLocationError("");
  }

  async function saveLocation(e: React.FormEvent) {
    e.preventDefault();
    setLocationSaving(true);
    setLocationError("");

    try {
      if (!locationForm.name.trim()) {
        setLocationError("Location name is required.");
        return;
      }

      const latitude = locationForm.latitude.trim()
        ? Number(locationForm.latitude)
        : null;
      const longitude = locationForm.longitude.trim()
        ? Number(locationForm.longitude)
        : null;

      if (
        (latitude != null && Number.isNaN(latitude)) ||
        (longitude != null && Number.isNaN(longitude))
      ) {
        setLocationError("Enter valid GPS coordinates or leave them blank.");
        return;
      }

      const payload = {
        name: locationForm.name.trim(),
        address: locationForm.address.trim() || undefined,
        latitude,
        longitude,
        geofenceRadiusMeters: locationForm.geofenceRadiusMeters.trim()
          ? Number(locationForm.geofenceRadiusMeters)
          : null,
        isActive: locationForm.isActive,
      };

      if (editingId) {
        await apiClient(`/api/v1/locations/${editingId}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      } else {
        await apiClient("/api/v1/locations", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }

      closeLocationPanel();
      await refreshLocations();
    } catch (err) {
      setLocationError(
        err instanceof Error ? err.message : "Failed to save location."
      );
    } finally {
      setLocationSaving(false);
    }
  }

  async function deactivateLocation(id: string) {
    if (!window.confirm("Deactivate this location? Shifts linked to it keep history.")) {
      return;
    }

    try {
      await apiClient(`/api/v1/locations/${id}`, { method: "DELETE" });
      await refreshLocations();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to deactivate location.");
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy">{pageTitle}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {pageDescription ??
            (tenantName
              ? `Policies and operational sites for ${tenantName}`
              : "Configure geofencing and fleet locations for your company.")}
        </p>
      </div>

      <div className="-mx-1 flex gap-2 overflow-x-auto border-b border-border px-1">
        <button
          type="button"
          onClick={() => setTab("modules")}
          className={cn(
            "inline-flex shrink-0 items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors",
            tab === "modules"
              ? "border-orange text-navy"
              : "border-transparent text-muted-foreground hover:text-navy"
          )}
        >
          <LayoutGrid className="h-4 w-4" />
          Modules
        </button>
        <button
          type="button"
          onClick={() => setTab("navigation")}
          className={cn(
            "inline-flex shrink-0 items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors",
            tab === "navigation"
              ? "border-orange text-navy"
              : "border-transparent text-muted-foreground hover:text-navy"
          )}
        >
          <ListOrdered className="h-4 w-4" />
          Menu order
        </button>
        <button
          type="button"
          onClick={() => setTab("policies")}
          className={cn(
            "inline-flex shrink-0 items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors",
            tab === "policies"
              ? "border-orange text-navy"
              : "border-transparent text-muted-foreground hover:text-navy"
          )}
        >
          <Shield className="h-4 w-4" />
          Company Policies
        </button>
        <button
          type="button"
          onClick={() => setTab("holidays")}
          className={cn(
            "inline-flex shrink-0 items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors",
            tab === "holidays"
              ? "border-orange text-navy"
              : "border-transparent text-muted-foreground hover:text-navy"
          )}
        >
          <CalendarDays className="h-4 w-4" />
          Holidays & Pay
        </button>
        <button
          type="button"
          onClick={() => setTab("payroll")}
          className={cn(
            "inline-flex shrink-0 items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors",
            tab === "payroll"
              ? "border-orange text-navy"
              : "border-transparent text-muted-foreground hover:text-navy"
          )}
        >
          <Landmark className="h-4 w-4" />
          Payroll
        </button>
        <button
          type="button"
          onClick={() => setTab("webhooks")}
          className={cn(
            "inline-flex shrink-0 items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors",
            tab === "webhooks"
              ? "border-orange text-navy"
              : "border-transparent text-muted-foreground hover:text-navy"
          )}
        >
          <Plug className="h-4 w-4" />
          Webhooks
        </button>
        <button
          type="button"
          onClick={() => setTab("locations")}
          className={cn(
            "inline-flex shrink-0 items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors",
            tab === "locations"
              ? "border-orange text-navy"
              : "border-transparent text-muted-foreground hover:text-navy"
          )}
        >
          <MapPin className="h-4 w-4" />
          Location Management
        </button>
        <button
          type="button"
          onClick={() => setTab("security")}
          className={cn(
            "inline-flex shrink-0 items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors",
            tab === "security"
              ? "border-orange text-navy"
              : "border-transparent text-muted-foreground hover:text-navy"
          )}
        >
          <Shield className="h-4 w-4" />
          Security Profiles
        </button>
      </div>

      {tab === "modules" && (
        <ModulesSettingsPanel
          initialSettings={settings}
          onSettingsChange={setSettings}
        />
      )}

      {tab === "navigation" && (
        <NavigationSettingsPanel
          initialSettings={settings}
          onSettingsChange={setSettings}
        />
      )}

      {tab === "policies" && (
        <form
          onSubmit={savePolicies}
          className="max-w-2xl rounded-2xl border border-border bg-white p-6 shadow-sm"
        >
          <div className="mb-6 flex items-start gap-3">
            <div className="rounded-lg bg-orange/10 p-2 text-orange">
              <Settings2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-navy">Clock-in policies</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Geofence radius applies when a shift is linked to a location with GPS
                coordinates. Out-of-bounds punches are recorded with a supervisor flag.
              </p>
            </div>
          </div>

          <div className="space-y-5">
            <div>
              <label
                htmlFor="clockInRadius"
                className="mb-1.5 block text-sm font-medium text-navy"
              >
                Geofence clock-in radius
              </label>
              <select
                id="clockInRadius"
                value={clockInRadius}
                onChange={(e) => setClockInRadius(Number(e.target.value))}
                className="w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
              >
                {CLOCK_IN_RADIUS_PRESETS.map((value) => (
                  <option key={value} value={value}>
                    {value} meters
                  </option>
                ))}
              </select>
              <p className="mt-1.5 text-xs text-muted-foreground">
                Drivers must be within this distance of the shift site to clock in as in
                bounds.
              </p>
            </div>

            <label className="flex items-start gap-3 rounded-xl border border-border bg-canvas px-4 py-3">
              <input
                type="checkbox"
                checked={allowMobileClockIn}
                onChange={(e) => setAllowMobileClockIn(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-border text-orange focus:ring-orange"
              />
              <span>
                <span className="block text-sm font-medium text-navy">
                  Allow mobile GPS clock-in
                </span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  When disabled, punches submitted with device GPS coordinates are blocked.
                </span>
              </span>
            </label>

            <label className="flex items-start gap-3 rounded-xl border border-border bg-canvas px-4 py-3">
              <input
                type="checkbox"
                checked={blockOutOfBounds}
                onChange={(e) => setBlockOutOfBounds(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-border text-orange focus:ring-orange"
              />
              <span>
                <span className="block text-sm font-medium text-navy">
                  Block out-of-bounds clock-ins
                </span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  When enabled, drivers outside the depot radius cannot clock in.
                  Supervisors are still alerted on every out-of-bounds attempt.
                </span>
              </span>
            </label>

            <label className="flex items-start gap-3 rounded-xl border border-border bg-canvas px-4 py-3">
              <input
                type="checkbox"
                checked={liveGpsEnabled}
                onChange={(e) => setLiveGpsEnabled(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-border text-orange focus:ring-orange"
              />
              <span>
                <span className="block text-sm font-medium text-navy">
                  Enable live GPS map
                </span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  When enabled, supervisors can view driver locations on the Live GPS map
                  while employees are clocked in. Mobile devices share location during
                  active shifts only.
                </span>
              </span>
            </label>

            <label className="flex items-start gap-3 rounded-xl border border-border bg-canvas px-4 py-3">
              <input
                type="checkbox"
                checked={timesheetAutoApprove}
                onChange={(e) => setTimesheetAutoApprove(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-border text-orange focus:ring-orange"
              />
              <span>
                <span className="block text-sm font-medium text-navy">
                  Auto-approve timesheets on submit
                </span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  Deputy Premium-style: when employees submit timesheets, they are
                  approved immediately without supervisor review.
                </span>
              </span>
            </label>

            <label className="flex items-start gap-3 rounded-xl border border-border bg-canvas px-4 py-3">
              <input
                type="checkbox"
                checked={ssoGoogleEnabled}
                onChange={(e) => setSsoGoogleEnabled(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-border text-orange focus:ring-orange"
              />
              <span>
                <span className="block text-sm font-medium text-navy">
                  Allow Google sign-in
                </span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  Requires GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET on the server.
                </span>
              </span>
            </label>

            <label className="flex items-start gap-3 rounded-xl border border-border bg-canvas px-4 py-3">
              <input
                type="checkbox"
                checked={ssoMicrosoftEnabled}
                onChange={(e) => setSsoMicrosoftEnabled(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-border text-orange focus:ring-orange"
              />
              <span>
                <span className="block text-sm font-medium text-navy">
                  Allow Microsoft sign-in
                </span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  Requires Azure AD app registration (AZURE_AD_CLIENT_ID / SECRET).
                </span>
              </span>
            </label>

            <label className="flex items-start gap-3 rounded-xl border border-border bg-canvas px-4 py-3">
              <input
                type="checkbox"
                checked={requireOnboardingComplete}
                onChange={(e) => setRequireOnboardingComplete(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-border text-orange focus:ring-orange"
              />
              <span>
                <span className="block text-sm font-medium text-navy">
                  Block scheduling until onboarding is complete
                </span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  When enabled, employees cannot be assigned shifts until all required
                  onboarding steps are finished or waived by an admin.
                </span>
              </span>
            </label>

            <label className="flex items-start gap-3 rounded-xl border border-border bg-canvas px-4 py-3">
              <input
                type="checkbox"
                checked={requireSchedulePublish}
                onChange={(e) => setRequireSchedulePublish(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-border text-orange focus:ring-orange"
              />
              <span>
                <span className="block text-sm font-medium text-navy">
                  Require schedule publish before employees see shifts
                </span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  When enabled, new and edited shifts stay as drafts until a manager
                  publishes the week. Employees are notified on publish, not on draft edits.
                </span>
              </span>
            </label>

            <div>
              <label
                htmlFor="holidayPayMultiplier"
                className="mb-1.5 block text-sm font-medium text-navy"
              >
                Holiday pay multiplier
              </label>
              <input
                id="holidayPayMultiplier"
                type="number"
                min={1}
                max={3}
                step={0.01}
                value={holidayPayMultiplier}
                onChange={(e) => setHolidayPayMultiplier(e.target.value)}
                className="w-full max-w-xs rounded-lg border border-border bg-white px-3 py-2 text-sm"
              />
              <p className="mt-1.5 text-xs text-muted-foreground">
                Holiday hours are paid at hourly rate × this multiplier (default 1.5×).
                Configure holiday dates under the Holidays & Pay tab.
              </p>
            </div>
          </div>

          {policyError && (
            <p className="mt-4 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {policyError}
            </p>
          )}
          {policyMessage && (
            <p className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
              {policyMessage}
            </p>
          )}

          <button
            type="submit"
            disabled={policySaving}
            className="mt-6 rounded-lg bg-orange px-4 py-2.5 text-sm font-semibold text-orange-foreground hover:bg-orange-hover disabled:opacity-60"
          >
            {policySaving ? "Saving…" : "Save policies"}
          </button>
        </form>
      )}

      {tab === "holidays" && (
        <HolidaysSettingsPanel initialHolidays={initialHolidays} />
      )}

      {tab === "payroll" && (
        <PayrollSettingsPanel
          initialSettings={settings}
          initialExportLogs={initialPayrollExportLogs}
          onSettingsChange={setSettings}
        />
      )}

      {tab === "webhooks" && (
        <WebhooksSettingsPanel initialEndpoints={initialWebhooks} />
      )}

      {tab === "locations" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">
              Depots, hubs, and job sites used for shift geofencing.
            </p>
            <button
              type="button"
              onClick={openCreateLocation}
              className="inline-flex items-center gap-2 rounded-lg bg-orange px-3 py-2 text-sm font-semibold text-orange-foreground hover:bg-orange-hover"
            >
              <Plus className="h-4 w-4" />
              Add location
            </button>
          </div>

          <div className="overflow-hidden rounded-2xl border border-border bg-white shadow-sm">
            {locations.length === 0 ? (
              <p className="p-8 text-sm text-muted-foreground">
                No locations yet. Add your first depot or job site with GPS coordinates.
              </p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-canvas text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">Name</th>
                    <th className="px-4 py-3 font-medium">Address</th>
                    <th className="px-4 py-3 font-medium">GPS</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {locations.map((location) => (
                    <tr key={location.id} className="border-b border-border last:border-0">
                      <td className="px-4 py-3 font-medium text-navy">{location.name}</td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {location.address || "—"}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                        {location.latitude != null && location.longitude != null
                          ? `${location.latitude.toFixed(5)}, ${location.longitude.toFixed(5)}`
                          : "Not set"}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={cn(
                            "inline-flex rounded-full px-2 py-0.5 text-xs font-medium",
                            location.isActive
                              ? "bg-emerald-50 text-emerald-800"
                              : "bg-slate-100 text-slate-600"
                          )}
                        >
                          {location.isActive ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditLocation(location)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-orange hover:underline"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Edit
                          </button>
                          {location.isActive && (
                            <button
                              type="button"
                              onClick={() => void deactivateLocation(location.id)}
                              className="text-xs font-medium text-muted-foreground hover:text-destructive"
                            >
                              Deactivate
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {panelOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-navy/40">
          <div className="h-full w-full max-w-md overflow-y-auto bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <h3 className="text-lg font-semibold text-navy">
                {editingId ? "Edit location" : "Add location"}
              </h3>
              <button
                type="button"
                onClick={closeLocationPanel}
                className="rounded-lg p-1 text-muted-foreground hover:bg-canvas"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={saveLocation} className="space-y-4 p-6">
              <div>
                <label htmlFor="loc-name" className="mb-1.5 block text-sm font-medium text-navy">
                  Name
                </label>
                <input
                  id="loc-name"
                  value={locationForm.name}
                  onChange={(e) =>
                    setLocationForm({ ...locationForm, name: e.target.value })
                  }
                  className="w-full rounded-lg border border-border px-3 py-2 text-sm"
                  placeholder="Main Depot"
                />
              </div>

              <div>
                <label
                  htmlFor="loc-address"
                  className="mb-1.5 block text-sm font-medium text-navy"
                >
                  Address
                </label>
                <textarea
                  id="loc-address"
                  value={locationForm.address}
                  onChange={(e) =>
                    setLocationForm({ ...locationForm, address: e.target.value })
                  }
                  rows={2}
                  className="w-full rounded-lg border border-border px-3 py-2 text-sm"
                  placeholder="123 Logistics Way, City"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="loc-lat"
                    className="mb-1.5 block text-sm font-medium text-navy"
                  >
                    Latitude
                  </label>
                  <input
                    id="loc-lat"
                    value={locationForm.latitude}
                    onChange={(e) =>
                      setLocationForm({ ...locationForm, latitude: e.target.value })
                    }
                    className="w-full rounded-lg border border-border px-3 py-2 text-sm font-mono"
                    placeholder="40.71280"
                  />
                </div>
                <div>
                  <label
                    htmlFor="loc-lng"
                    className="mb-1.5 block text-sm font-medium text-navy"
                  >
                    Longitude
                  </label>
                  <input
                    id="loc-lng"
                    value={locationForm.longitude}
                    onChange={(e) =>
                      setLocationForm({ ...locationForm, longitude: e.target.value })
                    }
                    className="w-full rounded-lg border border-border px-3 py-2 text-sm font-mono"
                    placeholder="-74.00600"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="loc-radius"
                  className="mb-1.5 block text-sm font-medium text-navy"
                >
                  Site override radius (optional)
                </label>
                <input
                  id="loc-radius"
                  value={locationForm.geofenceRadiusMeters}
                  onChange={(e) =>
                    setLocationForm({
                      ...locationForm,
                      geofenceRadiusMeters: e.target.value,
                    })
                  }
                  className="w-full rounded-lg border border-border px-3 py-2 text-sm"
                  placeholder="Leave blank to use company default"
                />
              </div>

              {editingId && (
                <label className="flex items-center gap-2 text-sm text-navy">
                  <input
                    type="checkbox"
                    checked={locationForm.isActive}
                    onChange={(e) =>
                      setLocationForm({ ...locationForm, isActive: e.target.checked })
                    }
                    className="h-4 w-4 rounded border-border text-orange"
                  />
                  Active location
                </label>
              )}

              {locationError && (
                <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {locationError}
                </p>
              )}

              <button
                type="submit"
                disabled={locationSaving}
                className="w-full rounded-lg bg-orange py-2.5 text-sm font-semibold text-orange-foreground hover:bg-orange-hover disabled:opacity-60"
              >
                {locationSaving ? "Saving…" : editingId ? "Update location" : "Create location"}
              </button>
            </form>
          </div>
        </div>
      )}

      {tab === "security" && <SecurityProfilesSettingsPanel />}
    </div>
  );
}
