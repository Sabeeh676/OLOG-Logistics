"use client";

import {
  Coffee,
  Loader2,
  LogIn,
  LogOut,
  MapPin,
  Play,
  Timer,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { apiClient } from "@/lib/api/client";
import type { AttendanceSnapshot, TimePunchRecord } from "@/lib/attendance/types";
import {
  ATTENDANCE_STATUS_LABELS,
  GEOFENCE_STATUS_LABELS,
  PUNCH_TYPE_LABELS,
} from "@/lib/attendance/types";
import type { TimePunchType } from "@/generated/prisma/client";
import { formatAppTime } from "@/lib/format/date";
import {
  captureGeolocation,
  clearDevGeoOverride,
  getDevGeoOverride,
  getGeoPermissionState,
  resolvePunchCoordinates,
  setDevGeoOverride,
  type GeoPermissionState,
} from "@/lib/geolocation/capture";
import { useHydrated } from "@/hooks/use-hydrated";
import { isClientProductionDeploy } from "@/lib/env/client-production";
import { cn } from "@/lib/utils";

type TimecardClockProps = {
  initialSnapshot: AttendanceSnapshot;
  onPunchRecorded?: () => void;
};

type PunchAction = {
  type: TimePunchType;
  label: string;
  icon: typeof LogIn;
  variant: "primary" | "secondary" | "danger";
};

function todayDateParam(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function buildActions(snapshot: AttendanceSnapshot): PunchAction[] {
  return snapshot.allowedActions.map((type) => {
    switch (type) {
      case "CLOCK_IN":
        return {
          type,
          label: "Clock In",
          icon: LogIn,
          variant: "primary" as const,
        };
      case "CLOCK_OUT":
        return {
          type,
          label: "Clock Out",
          icon: LogOut,
          variant: "danger" as const,
        };
      case "BREAK_START":
        return {
          type,
          label: "Start Break",
          icon: Coffee,
          variant: "secondary" as const,
        };
      case "BREAK_END":
        return {
          type,
          label: "End Break",
          icon: Play,
          variant: "primary" as const,
        };
      default:
        return {
          type,
          label: PUNCH_TYPE_LABELS[type],
          icon: Timer,
          variant: "secondary" as const,
        };
    }
  });
}

function statusStyles(status: AttendanceSnapshot["status"]) {
  switch (status) {
    case "WORKING":
      return "bg-emerald-50 text-emerald-800 ring-emerald-200";
    case "ON_BREAK":
      return "bg-amber-50 text-amber-900 ring-amber-200";
    default:
      return "bg-slate-100 text-slate-700 ring-slate-200";
  }
}

export function TimecardClock({
  initialSnapshot,
  onPunchRecorded,
}: TimecardClockProps) {
  const hydrated = useHydrated();
  const [snapshot, setSnapshot] = useState(initialSnapshot);
  const [now, setNow] = useState(() => new Date());
  const [loadingType, setLoadingType] = useState<TimePunchType | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [geoWarning, setGeoWarning] = useState("");
  const [geoPermission, setGeoPermission] = useState<GeoPermissionState>("prompt");
  const [requestingGeo, setRequestingGeo] = useState(false);
  const [devLat, setDevLat] = useState("");
  const [devLng, setDevLng] = useState("");
  const isDev =
    process.env.NODE_ENV === "development" && !isClientProductionDeploy();

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    void getGeoPermissionState().then(setGeoPermission);
    const override = getDevGeoOverride();
    if (override) {
      setDevLat(String(override.latitude));
      setDevLng(String(override.longitude));
    }
  }, []);

  const needsGeoForClockIn = snapshot.allowedActions.includes("CLOCK_IN");

  async function requestLocationAccess() {
    setRequestingGeo(true);
    setGeoWarning("");
    try {
      const result = await captureGeolocation();
      setGeoPermission(result.permission);
      if (result.latitude != null && result.longitude != null) {
        setGeoWarning(
          `GPS ready (${result.latitude.toFixed(5)}, ${result.longitude.toFixed(5)}). You can clock in now.`
        );
      } else if (result.message) {
        setGeoWarning(result.message);
      }
    } finally {
      setRequestingGeo(false);
    }
  }

  function saveDevGeoOverride() {
    const latitude = Number(devLat);
    const longitude = Number(devLng);
    if (Number.isNaN(latitude) || Number.isNaN(longitude)) {
      setGeoWarning("Enter valid latitude and longitude for the dev GPS simulator.");
      return;
    }
    setDevGeoOverride(latitude, longitude);
    setGeoWarning(
      `Dev GPS set to ${latitude.toFixed(5)}, ${longitude.toFixed(5)}. Clock out, then clock in again to test geofence.`
    );
  }

  function removeDevGeoOverride() {
    clearDevGeoOverride();
    setDevLat("");
    setDevLng("");
    setGeoWarning("Dev GPS simulator cleared.");
  }

  const actions = useMemo(() => buildActions(snapshot), [snapshot]);

  const refreshSnapshot = useCallback(async () => {
    const data = await apiClient<AttendanceSnapshot>(
      `/api/v1/attendance/punch?date=${todayDateParam()}`
    );
    setSnapshot(data);
  }, []);

  async function handlePunch(type: TimePunchType) {
    setLoadingType(type);
    setError("");
    setNotice("");
    setGeoWarning("");

    try {
      const geo = await captureGeolocation();
      setGeoPermission(geo.permission);

      const resolved = resolvePunchCoordinates(geo, {
        latitude: devLat,
        longitude: devLng,
      });
      const coords = resolved
        ? { latitude: resolved.latitude, longitude: resolved.longitude }
        : null;

      if (!coords && type === "CLOCK_IN") {
        setGeoWarning(
          geo.message ??
            "No GPS coordinates captured. On desktop, paste depot coordinates in the Dev GPS simulator below, then clock in again."
        );
      } else if (
        resolved &&
        (resolved.source === "dev-manual" || resolved.source === "dev-override")
      ) {
        setDevGeoOverride(resolved.latitude, resolved.longitude);
      }

      const result = await apiClient<{
        punch: TimePunchRecord;
        snapshot: AttendanceSnapshot;
      }>("/api/v1/attendance/punch", {
        method: "POST",
        body: JSON.stringify({
          type,
          latitude: coords?.latitude,
          longitude: coords?.longitude,
          shiftId: snapshot.activeShift?.id,
        }),
      });

      setSnapshot(result.snapshot);
      const geofence = result.punch.geofenceStatus;
      if (geofence === "OUT_OF_BOUNDS") {
        const meters = result.punch.distanceMeters;
        setGeoWarning(
          meters != null
            ? `Clock-in recorded outside the geofence (${meters}m from site). Your supervisor has been flagged.`
            : "Clock-in recorded outside the allowed geofence. Your supervisor has been flagged."
        );
      } else if (geofence === "IN_BOUNDS") {
        setGeoWarning("Clock-in recorded inside the geofence.");
      } else if (geofence === "NOT_APPLICABLE" && type === "CLOCK_IN") {
        setGeoWarning(
          "Clock-in recorded, but this shift has no geofence site linked. In Scheduling, set the Geofence site dropdown to your depot."
        );
      } else if (!coords) {
        setGeoWarning(geo.message ?? "No GPS coordinates were captured for this punch.");
      } else if (resolved?.source === "dev-manual" || resolved?.source === "dev-override") {
        setGeoWarning(
          `Clock-in used test coordinates (${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}).`
        );
      }
      setNotice(`${PUNCH_TYPE_LABELS[type]} recorded at ${formatAppTime(new Date())}.`);
      onPunchRecorded?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to record punch.");
    } finally {
      setLoadingType(null);
    }
  }

  const clockDisplay = hydrated
    ? now.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })
    : "--:--:--";

  const dateDisplay = hydrated
    ? now.toLocaleDateString([], {
        weekday: "long",
        month: "long",
        day: "numeric",
      })
    : "Loading…";

  return (
    <div className="space-y-6">
      <div className="overflow-hidden rounded-2xl border border-border bg-white shadow-sm">
        <div className="bg-gradient-to-br from-navy to-navy/90 px-6 py-8 text-white">
          <p className="text-sm font-medium text-white/70">{dateDisplay}</p>
          <p className="mt-2 font-mono text-5xl font-bold tracking-tight tabular-nums">
            {clockDisplay}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ring-1 ring-inset",
                statusStyles(snapshot.status)
              )}
            >
              {ATTENDANCE_STATUS_LABELS[snapshot.status]}
            </span>
            {snapshot.activeShift && (
              <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 text-xs text-white/90">
                <MapPin className="h-3.5 w-3.5" />
                {snapshot.activeShift.location ?? "Scheduled shift"}
              </span>
            )}
          </div>
        </div>

        <div className="space-y-4 p-6">
          {snapshot.activeShift && (
            <div className="rounded-xl border border-border bg-canvas px-4 py-3 text-sm">
              <p className="font-medium text-navy">Linked shift</p>
              <p className="mt-1 text-muted-foreground">
                {formatAppTime(new Date(snapshot.activeShift.startTime))} –{" "}
                {formatAppTime(new Date(snapshot.activeShift.endTime))}
              </p>
            </div>
          )}

          {needsGeoForClockIn && geoPermission !== "granted" && !devLat && !devLng && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
              <p className="font-medium">GPS required for geofence clock-in</p>
              <p className="mt-1 text-xs leading-relaxed text-amber-900/90">
                {geoPermission === "denied"
                  ? "Location is blocked for this site. Open the lock icon next to the URL → Site settings → Location → Allow, then refresh."
                  : "Allow location when prompted, or click below to request access before clocking in."}
              </p>
              <button
                type="button"
                onClick={() => void requestLocationAccess()}
                disabled={requestingGeo}
                className="mt-3 inline-flex items-center gap-2 rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs font-semibold text-amber-950 hover:bg-amber-100 disabled:opacity-60"
              >
                {requestingGeo ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <MapPin className="h-3.5 w-3.5" />
                )}
                Enable GPS location
              </button>
            </div>
          )}

          {isDev && (
            <div className="rounded-xl border border-dashed border-orange/40 bg-orange/5 px-4 py-3 text-sm">
              <p className="font-semibold text-navy">Dev GPS simulator</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Paste depot coordinates from Company Settings. They are used automatically
                when you clock in — no extra button click needed.
              </p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  value={devLat}
                  onChange={(e) => setDevLat(e.target.value)}
                  placeholder="Latitude"
                  className="rounded-lg border border-border bg-white px-3 py-2 text-sm font-mono"
                />
                <input
                  type="text"
                  value={devLng}
                  onChange={(e) => setDevLng(e.target.value)}
                  placeholder="Longitude"
                  className="rounded-lg border border-border bg-white px-3 py-2 text-sm font-mono"
                />
              </div>
              {(devLat || devLng) && (
                <p className="mt-2 text-xs font-medium text-emerald-800">
                  Test coordinates ready — clock in to apply geofence check.
                </p>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={saveDevGeoOverride}
                  className="rounded-lg border border-orange/30 bg-white px-3 py-2 text-xs font-medium text-navy hover:bg-canvas"
                >
                  Remember for session
                </button>
                <button
                  type="button"
                  onClick={removeDevGeoOverride}
                  className="rounded-lg border border-border bg-white px-3 py-2 text-xs font-medium text-muted-foreground hover:bg-canvas"
                >
                  Clear
                </button>
              </div>
            </div>
          )}

          <div
            className={cn(
              "grid gap-3",
              actions.length > 1 ? "sm:grid-cols-2" : "grid-cols-1"
            )}
          >
            {actions.map((action) => {
              const Icon = action.icon;
              const isLoading = loadingType === action.type;

              return (
                <button
                  key={action.type}
                  type="button"
                  disabled={Boolean(loadingType)}
                  onClick={() => handlePunch(action.type)}
                  className={cn(
                    "flex min-h-[3.5rem] items-center justify-center gap-2 rounded-xl px-4 py-4 text-sm font-semibold transition-all disabled:opacity-60",
                    action.variant === "primary" &&
                      "bg-orange text-orange-foreground shadow-sm hover:bg-orange-hover",
                    action.variant === "secondary" &&
                      "border border-border bg-white text-navy hover:bg-canvas",
                    action.variant === "danger" &&
                      "border border-destructive/30 bg-destructive/5 text-destructive hover:bg-destructive/10"
                  )}
                >
                  {isLoading ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <Icon className="h-5 w-5" />
                  )}
                  {action.label}
                </button>
              );
            })}
          </div>

          {error && (
            <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          )}
          {notice && (
            <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
              {notice}
            </p>
          )}
          {geoWarning && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
              {geoWarning}
            </p>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-white p-6 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-navy">Today&apos;s punches</h3>
          <button
            type="button"
            onClick={() => void refreshSnapshot()}
            className="text-xs font-medium text-orange hover:underline"
          >
            Refresh
          </button>
        </div>

        {snapshot.punches.length === 0 ? (
          <p className="text-sm text-muted-foreground">No punches recorded today.</p>
        ) : (
          <ul className="space-y-3">
            {snapshot.punches.map((punch) => (
              <li
                key={punch.id}
                className="flex items-start justify-between gap-3 rounded-xl border border-border px-4 py-3"
              >
                <div>
                  <p className="text-sm font-medium text-navy">
                    {PUNCH_TYPE_LABELS[punch.type]}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {formatAppTime(new Date(punch.punchedAt))}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1">
                  {punch.geofenceStatus === "OUT_OF_BOUNDS" ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-900">
                      <MapPin className="h-3.5 w-3.5" />
                      Out of bounds
                      {punch.distanceMeters != null ? ` · ${punch.distanceMeters}m` : ""}
                    </span>
                  ) : punch.geofenceStatus === "IN_BOUNDS" ? (
                    <span className="inline-flex items-center gap-1 text-xs text-emerald-700">
                      <MapPin className="h-3.5 w-3.5" />
                      In geofence
                    </span>
                  ) : punch.latitude != null && punch.longitude != null ? (
                    <span className="inline-flex items-center gap-1 text-xs text-emerald-700">
                      <MapPin className="h-3.5 w-3.5" />
                      GPS
                    </span>
                  ) : punch.geofenceStatus ? (
                    <span className="text-xs text-muted-foreground">
                      {GEOFENCE_STATUS_LABELS[punch.geofenceStatus]}
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground">No GPS</span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
