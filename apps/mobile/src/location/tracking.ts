import * as Location from "expo-location";
import type { AttendanceStatus } from "@/types/api";
import {
  startBackgroundLocationTask,
  stopBackgroundLocationTask,
} from "@/location/background-task";
import { submitLocationPing } from "@/location/ping";
import {
  clearLocationSession,
  saveLocationSession,
  type LocationSession,
} from "@/location/session-store";

let watchSubscription: Location.LocationSubscription | null = null;
let activeSessionKey: string | null = null;

function shouldTrack(status: AttendanceStatus): boolean {
  return status === "WORKING" || status === "ON_BREAK";
}

async function sendCurrentPosition(session: LocationSession): Promise<void> {
  const position = await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.Balanced,
  });

  await submitLocationPing(session, {
    latitude: position.coords.latitude,
    longitude: position.coords.longitude,
    accuracy: position.coords.accuracy,
    heading: position.coords.heading,
    speed: position.coords.speed,
    recordedAt: new Date(position.timestamp).toISOString(),
  });
}

export async function syncLiveLocationTracking(input: {
  token: string;
  tenantId: string;
  status: AttendanceStatus;
  shiftId?: string | null;
}): Promise<void> {
  if (!shouldTrack(input.status)) {
    await stopLiveLocationTracking();
    return;
  }

  const session: LocationSession = {
    token: input.token,
    tenantId: input.tenantId,
    shiftId: input.shiftId ?? null,
  };

  const sessionKey = `${input.tenantId}:${input.token.slice(0, 12)}`;
  if (activeSessionKey === sessionKey && watchSubscription) {
    await saveLocationSession(session);
    return;
  }

  await startLiveLocationTracking(session);
}

export async function startLiveLocationTracking(
  session: LocationSession
): Promise<void> {
  await stopLiveLocationTracking();

  const foreground = await Location.requestForegroundPermissionsAsync();
  if (foreground.status !== "granted") {
    return;
  }

  await saveLocationSession(session);
  activeSessionKey = `${session.tenantId}:${session.token.slice(0, 12)}`;

  try {
    await sendCurrentPosition(session);
  } catch {
    // Server may reject if policy disabled; tracking still attempts periodically.
  }

  watchSubscription = await Location.watchPositionAsync(
    {
      accuracy: Location.Accuracy.Balanced,
      timeInterval: 60_000,
      distanceInterval: 50,
    },
    (position) => {
      void submitLocationPing(session, {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy: position.coords.accuracy,
        heading: position.coords.heading,
        speed: position.coords.speed,
        recordedAt: new Date(position.timestamp).toISOString(),
      }).catch(() => undefined);
    }
  );

  const background = await Location.requestBackgroundPermissionsAsync();
  if (background.status === "granted") {
    await startBackgroundLocationTask();
  }
}

export async function stopLiveLocationTracking(): Promise<void> {
  if (watchSubscription) {
    watchSubscription.remove();
    watchSubscription = null;
  }

  activeSessionKey = null;
  await stopBackgroundLocationTask();
  await clearLocationSession();
}
