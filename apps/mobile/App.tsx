import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import {
  NavigationContainer,
  type NavigationContainerRef,
} from "@react-navigation/native";
import * as Notifications from "expo-notifications";
import { StatusBar } from "expo-status-bar";
import { clearSession, loadSession, saveSession, type StoredSession } from "@/auth/session";
import { apiRequest } from "@/api/client";
import {
  AppNavigator,
  type MainTabParamList,
} from "@/navigation/AppNavigator";
import { LoginScreen } from "@/screens/LoginScreen";
import { navigateFromPushNotification } from "@/push/navigation";
import { registerForPushNotifications, unregisterPushToken } from "@/push/register";
import { stopLiveLocationTracking } from "@/location/tracking";
import { colors } from "@/theme";

export default function App() {
  const [booting, setBooting] = useState(true);
  const [session, setSession] = useState<StoredSession | null>(null);
  const pushTokenRef = useRef<string | null>(null);
  const navigationRef = useRef<NavigationContainerRef<MainTabParamList>>(null);

  useEffect(() => {
    void (async () => {
      try {
        const stored = await loadSession();
        if (!stored) {
          setSession(null);
          return;
        }

        try {
          const me = await apiRequest<{ user: StoredSession["user"] }>(
            "/api/v1/auth/me",
            { token: stored.token, tenantId: stored.tenantId }
          );
          const refreshed = {
            ...stored,
            user: me.user,
          };
          await saveSession(refreshed);
          setSession(refreshed);
        } catch {
          setSession(stored);
        }
      } catch {
        setSession(null);
      } finally {
        setBooting(false);
      }
    })();
  }, []);

  useEffect(() => {
    if (!session) return;
    void (async () => {
      const token = await registerForPushNotifications(
        session.token,
        session.tenantId
      );
      pushTokenRef.current = token;
    })();
  }, [session]);

  useEffect(() => {
    if (!session) return;

    function handleNotificationResponse(
      response: Notifications.NotificationResponse
    ) {
      const data = response.notification.request.content.data;
      navigateFromPushNotification(navigationRef.current, data);
    }

    const subscription =
      Notifications.addNotificationResponseReceivedListener(
        handleNotificationResponse
      );

    void Notifications.getLastNotificationResponseAsync().then((response) => {
      if (response) {
        handleNotificationResponse(response);
      }
    });

    return () => subscription.remove();
  }, [session]);

  async function handleLogout() {
    await stopLiveLocationTracking();
    if (session && pushTokenRef.current) {
      await unregisterPushToken(
        pushTokenRef.current,
        session.token,
        session.tenantId
      );
      pushTokenRef.current = null;
    }
    await clearSession();
    setSession(null);
  }

  if (booting) {
    return (
      <View style={styles.boot}>
        <ActivityIndicator size="large" color={colors.orange} />
        <StatusBar style="dark" />
      </View>
    );
  }

  return (
    <NavigationContainer ref={navigationRef}>
      <StatusBar style="dark" />
      {session ? (
        <AppNavigator
          token={session.token}
          tenantId={session.tenantId}
          user={session.user}
          onLogout={() => void handleLogout()}
        />
      ) : (
        <LoginScreen onLoggedIn={setSession} />
      )}
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  boot: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.canvas,
  },
});
