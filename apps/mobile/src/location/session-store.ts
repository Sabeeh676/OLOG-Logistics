import * as SecureStore from "expo-secure-store";

const KEY = "olog-live-location-session";

export type LocationSession = {
  token: string;
  tenantId: string;
  shiftId?: string | null;
};

export async function saveLocationSession(
  session: LocationSession
): Promise<void> {
  await SecureStore.setItemAsync(KEY, JSON.stringify(session));
}

export async function loadLocationSession(): Promise<LocationSession | null> {
  const raw = await SecureStore.getItemAsync(KEY);
  if (!raw) return null;

  try {
    return JSON.parse(raw) as LocationSession;
  } catch {
    return null;
  }
}

export async function clearLocationSession(): Promise<void> {
  await SecureStore.deleteItemAsync(KEY);
}
