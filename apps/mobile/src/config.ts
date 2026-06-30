import Constants from "expo-constants";

const extra = Constants.expoConfig?.extra as { apiUrl?: string } | undefined;

/**
 * Backend base URL for the OLOG web API.
 * - iOS simulator: http://localhost:3000
 * - Android emulator: http://10.0.2.2:3000
 * - Physical device: http://<your-lan-ip>:3000
 */
export const API_URL =
  process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, "") ??
  extra?.apiUrl?.replace(/\/$/, "") ??
  "http://localhost:3000";
