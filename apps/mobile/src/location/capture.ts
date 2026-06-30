import * as Location from "expo-location";

export type CapturedLocation = {
  latitude: number;
  longitude: number;
  label: string;
};

export async function capturePunchLocation(): Promise<CapturedLocation> {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (permission.status !== "granted") {
    throw new Error("Location permission is required to clock in or out.");
  }

  const position = await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.High,
  });

  const { latitude, longitude } = position.coords;
  return {
    latitude,
    longitude,
    label: `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`,
  };
}
