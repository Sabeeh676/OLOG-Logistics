export type GeoPermissionState = "granted" | "denied" | "prompt" | "unsupported";

export type GeolocationCaptureResult = {
  latitude: number | null;
  longitude: number | null;
  permission: GeoPermissionState;
  message: string | null;
  source: "device" | "dev-override" | null;
};

const DEV_GEO_STORAGE_KEY = "olog_dev_geo_override";

export async function getGeoPermissionState(): Promise<GeoPermissionState> {
  if (typeof navigator === "undefined" || !navigator.geolocation) {
    return "unsupported";
  }

  if (!navigator.permissions?.query) {
    return "prompt";
  }

  try {
    const status = await navigator.permissions.query({ name: "geolocation" });
    if (status.state === "granted") return "granted";
    if (status.state === "denied") return "denied";
    return "prompt";
  } catch {
    return "prompt";
  }
}

function messageForGeoError(code: number): string {
  switch (code) {
    case 1:
      return "Location permission is blocked. Click the lock icon in the address bar → Location → Allow, then refresh.";
    case 2:
      return "Windows could not provide a location. Turn on Settings → Privacy → Location, then use Chrome DevTools (F12) → ⋮ → More tools → Sensors → Location to simulate GPS for testing.";
    case 3:
      return "Location request timed out. Retry, or simulate coordinates in DevTools → Sensors.";
    default:
      return "Could not read GPS coordinates.";
  }
}

function tryGetPosition(
  options: PositionOptions
): Promise<{ position: GeolocationPosition | null; errorCode: number | null }> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) {
      resolve({ position: null, errorCode: null });
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => resolve({ position, errorCode: null }),
      (error) => resolve({ position: null, errorCode: error.code }),
      options
    );
  });
}

export function getDevGeoOverride(): {
  latitude: number;
  longitude: number;
} | null {
  if (process.env.NODE_ENV !== "development") return null;
  if (typeof window === "undefined") return null;

  try {
    const raw = sessionStorage.getItem(DEV_GEO_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { latitude: number; longitude: number };
    if (
      typeof parsed.latitude === "number" &&
      typeof parsed.longitude === "number" &&
      !Number.isNaN(parsed.latitude) &&
      !Number.isNaN(parsed.longitude)
    ) {
      return parsed;
    }
  } catch {
    /* ignore */
  }

  return null;
}

export function setDevGeoOverride(latitude: number, longitude: number): void {
  if (process.env.NODE_ENV !== "development") return;
  sessionStorage.setItem(
    DEV_GEO_STORAGE_KEY,
    JSON.stringify({ latitude, longitude })
  );
}

export function clearDevGeoOverride(): void {
  if (process.env.NODE_ENV !== "development") return;
  sessionStorage.removeItem(DEV_GEO_STORAGE_KEY);
}

export function resolvePunchCoordinates(
  geo: GeolocationCaptureResult,
  manual?: { latitude: string; longitude: string }
): {
  latitude: number;
  longitude: number;
  source: "device" | "dev-override" | "dev-manual";
} | null {
  if (geo.latitude != null && geo.longitude != null) {
    return {
      latitude: geo.latitude,
      longitude: geo.longitude,
      source: geo.source === "dev-override" ? "dev-override" : "device",
    };
  }

  if (manual?.latitude.trim() && manual?.longitude.trim()) {
    const latitude = Number(manual.latitude);
    const longitude = Number(manual.longitude);
    if (!Number.isNaN(latitude) && !Number.isNaN(longitude)) {
      return { latitude, longitude, source: "dev-manual" };
    }
  }

  const override = getDevGeoOverride();
  if (override) {
    return { ...override, source: "dev-override" };
  }

  return null;
}

export async function captureGeolocation(): Promise<GeolocationCaptureResult> {
  const devOverride = getDevGeoOverride();
  if (devOverride) {
    return {
      latitude: devOverride.latitude,
      longitude: devOverride.longitude,
      permission: "granted",
      message: null,
      source: "dev-override",
    };
  }

  if (typeof navigator === "undefined" || !navigator.geolocation) {
    return {
      latitude: null,
      longitude: null,
      permission: "unsupported",
      message:
        "This browser does not support GPS. Use Chrome or Edge, or enable the dev GPS simulator below.",
      source: null,
    };
  }

  const permission = await getGeoPermissionState();

  // Network/Wi-Fi location first — works on many Windows desktops without GPS hardware.
  const network = await tryGetPosition({
    enableHighAccuracy: false,
    timeout: 12000,
    maximumAge: 300_000,
  });

  if (network.position) {
    return {
      latitude: network.position.coords.latitude,
      longitude: network.position.coords.longitude,
      permission: "granted",
      message: null,
      source: "device",
    };
  }

  const precise = await tryGetPosition({
    enableHighAccuracy: true,
    timeout: 15000,
    maximumAge: 0,
  });

  if (precise.position) {
    return {
      latitude: precise.position.coords.latitude,
      longitude: precise.position.coords.longitude,
      permission: "granted",
      message: null,
      source: "device",
    };
  }

  const errorCode = precise.errorCode ?? network.errorCode ?? 2;

  return {
    latitude: null,
    longitude: null,
    permission: errorCode === 1 ? "denied" : permission,
    message: messageForGeoError(errorCode),
    source: null,
  };
}
