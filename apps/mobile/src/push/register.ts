import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import Constants from "expo-constants";
import { Platform } from "react-native";
import { apiRequest } from "@/api/client";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

export async function registerForPushNotifications(
  token: string,
  tenantId: string
): Promise<string | null> {
  if (!Device.isDevice) {
    return null;
  }

  const { status: existing } = await Notifications.getPermissionsAsync();
  let finalStatus = existing;
  if (existing !== "granted") {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }
  if (finalStatus !== "granted") {
    return null;
  }

  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ??
    Constants.easConfig?.projectId;

  const pushToken = await Notifications.getExpoPushTokenAsync(
    projectId ? { projectId } : undefined
  );

  const platform =
    Platform.OS === "ios"
      ? "ios"
      : Platform.OS === "android"
        ? "android"
        : "web";

  await apiRequest("/api/v1/mobile/push-tokens", {
    method: "POST",
    token,
    tenantId,
    body: {
      token: pushToken.data,
      platform,
    },
  });

  return pushToken.data;
}

export async function unregisterPushToken(
  pushToken: string,
  authToken: string,
  tenantId: string
): Promise<void> {
  try {
    await apiRequest("/api/v1/mobile/push-tokens", {
      method: "DELETE",
      token: authToken,
      tenantId,
      body: { token: pushToken },
    });
  } catch {
    // Best-effort on logout.
  }
}
