"use client";

import { Navigation, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { LiveGpsMap } from "@/components/live-gps/live-gps-map";
import { apiClient } from "@/lib/api/client";
import type {
  LiveDriverRecord,
  LocationHistoryPoint,
} from "@/lib/gps/types";
import { cn } from "@/lib/utils";

type LiveGpsResponse = {
  drivers: LiveDriverRecord[];
  refreshedAt: string;
};

type LocationHistoryResponse = {
  employeeId: string;
  employeeCode: string;
  name: string;
  points: LocationHistoryPoint[];
};

type LiveGpsModuleProps = {
  liveGpsEnabled: boolean;
  tenantName: string | null;
};

function formatLastSeen(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

function todayDateParam(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function LiveGpsModule({
  liveGpsEnabled,
  tenantName,
}: LiveGpsModuleProps) {
  const [drivers, setDrivers] = useState<LiveDriverRecord[]>([]);
  const [refreshedAt, setRefreshedAt] = useState<string | null>(null);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | null>(
    null
  );
  const [trail, setTrail] = useState<LocationHistoryPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refreshLive = useCallback(async () => {
    setError("");
    try {
      const data = await apiClient<LiveGpsResponse>("/api/v1/gps/live");
      setDrivers(data.drivers);
      setRefreshedAt(data.refreshedAt);
      if (
        selectedEmployeeId &&
        !data.drivers.some((driver) => driver.employeeId === selectedEmployeeId)
      ) {
        setSelectedEmployeeId(null);
        setTrail([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load live GPS.");
    } finally {
      setLoading(false);
    }
  }, [selectedEmployeeId]);

  const loadTrail = useCallback(async (employeeId: string) => {
    try {
      const history = await apiClient<LocationHistoryResponse>(
        `/api/v1/gps/history?employeeId=${employeeId}&date=${todayDateParam()}`
      );
      setTrail(history.points);
    } catch {
      setTrail([]);
    }
  }, []);

  useEffect(() => {
    if (!liveGpsEnabled) {
      setLoading(false);
      return;
    }

    void refreshLive();
    const timer = window.setInterval(() => void refreshLive(), 30_000);
    return () => window.clearInterval(timer);
  }, [liveGpsEnabled, refreshLive]);

  useEffect(() => {
    if (!selectedEmployeeId) {
      setTrail([]);
      return;
    }
    void loadTrail(selectedEmployeeId);
  }, [loadTrail, selectedEmployeeId]);

  if (!liveGpsEnabled) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
        Live GPS is disabled for {tenantName ?? "this company"}. Enable it under{" "}
        <strong>Settings → Company policies</strong> to start tracking clocked-in
        drivers on the map.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Navigation className="h-5 w-5 text-orange" />
            <h2 className="text-xl font-bold text-navy">Live GPS</h2>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Real-time locations for employees who are clocked in on mobile. Updates
            every 30 seconds.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refreshLive()}
          className="inline-flex items-center gap-2 rounded-lg border border-border bg-white px-3 py-2 text-sm font-medium text-navy hover:bg-canvas"
        >
          <RefreshCw className="h-4 w-4" />
          Refresh
        </button>
      </div>

      {error ? (
        <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
        <aside className="rounded-xl border border-border bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold text-navy">On shift now</h3>
            <span className="text-xs text-muted-foreground">
              {drivers.length} visible
            </span>
          </div>
          {refreshedAt ? (
            <p className="mt-1 text-xs text-muted-foreground">
              Updated {formatLastSeen(refreshedAt)}
            </p>
          ) : null}

          <div className="mt-4 space-y-2">
            {loading ? (
              <p className="text-sm text-muted-foreground">Loading drivers…</p>
            ) : drivers.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No clocked-in drivers with a recent GPS ping. Drivers appear here
                after they clock in on the mobile app.
              </p>
            ) : (
              drivers.map((driver) => (
                <button
                  key={driver.employeeId}
                  type="button"
                  onClick={() => setSelectedEmployeeId(driver.employeeId)}
                  className={cn(
                    "w-full rounded-lg border px-3 py-3 text-left transition-colors",
                    selectedEmployeeId === driver.employeeId
                      ? "border-orange bg-orange/5"
                      : "border-border hover:bg-canvas"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-navy">{driver.name}</span>
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                        driver.status === "ON_BREAK"
                          ? "bg-orange/15 text-orange"
                          : "bg-emerald-50 text-emerald-700"
                      )}
                    >
                      {driver.status === "ON_BREAK" ? "Break" : "Working"}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {driver.employeeCode}
                    {driver.shiftLocation ? ` · ${driver.shiftLocation}` : ""}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Last ping {formatLastSeen(driver.recordedAt)}
                    {driver.stale ? " · signal stale" : ""}
                  </p>
                </button>
              ))
            )}
          </div>
        </aside>

        <div className="overflow-hidden rounded-xl border border-border bg-white p-2 shadow-sm">
          <LiveGpsMap
            drivers={drivers}
            selectedEmployeeId={selectedEmployeeId}
            trail={trail}
            onSelectDriver={setSelectedEmployeeId}
          />
        </div>
      </div>
    </div>
  );
}
