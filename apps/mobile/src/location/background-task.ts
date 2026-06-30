import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import { APP_NAME } from "@/constants/branding";
import { submitLocationPing } from "@/location/ping";
import { loadLocationSession } from "@/location/session-store";

export const BACKGROUND_LOCATION_TASK = "olog-background-location";

TaskManager.defineTask(BACKGROUND_LOCATION_TASK, async ({ data, error }) => {
  if (error) return;

  const session = await loadLocationSession();
  if (!session) return;

  const payload = data as { locations?: Location.LocationObject[] } | undefined;
  const latest = payload?.locations?.[payload.locations.length - 1];
  if (!latest) return;

  try {
    await submitLocationPing(session, {
      latitude: latest.coords.latitude,
      longitude: latest.coords.longitude,
      accuracy: latest.coords.accuracy,
      heading: latest.coords.heading,
      speed: latest.coords.speed,
      recordedAt: new Date(latest.timestamp).toISOString(),
    });
  } catch {
    // Best-effort background delivery.
  }
});

export async function startBackgroundLocationTask(): Promise<boolean> {
  const backgroundPermission = await Location.getBackgroundPermissionsAsync();
  if (backgroundPermission.status !== "granted") {
    return false;
  }

  const started = await Location.hasStartedLocationUpdatesAsync(
    BACKGROUND_LOCATION_TASK
  );
  if (started) return true;

  await Location.startLocationUpdatesAsync(BACKGROUND_LOCATION_TASK, {
    accuracy: Location.Accuracy.Balanced,
    timeInterval: 60_000,
    distanceInterval: 50,
    showsBackgroundLocationIndicator: true,
    foregroundService: {
      notificationTitle: APP_NAME,
      notificationBody: "Sharing your location during your active shift.",
      notificationColor: "#ff6b00",
    },
  });

  return true;
}

export async function stopBackgroundLocationTask(): Promise<void> {
  const started = await Location.hasStartedLocationUpdatesAsync(
    BACKGROUND_LOCATION_TASK
  );
  if (!started) return;

  await Location.stopLocationUpdatesAsync(BACKGROUND_LOCATION_TASK);
}
