import { useEffect } from "react";
import { AppState } from "react-native";
import NetInfo from "@react-native-community/netinfo";
import { flushPunchQueue } from "@/attendance/sync-queue";

export function usePunchQueueSync(token: string, tenantId: string) {
  useEffect(() => {
    if (!token || !tenantId) return;

    void flushPunchQueue(token, tenantId);

    const unsubscribeNet = NetInfo.addEventListener((state) => {
      if (state.isConnected) {
        void flushPunchQueue(token, tenantId);
      }
    });

    const appStateSub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        void flushPunchQueue(token, tenantId);
      }
    });

    return () => {
      unsubscribeNet();
      appStateSub.remove();
    };
  }, [token, tenantId]);
}
