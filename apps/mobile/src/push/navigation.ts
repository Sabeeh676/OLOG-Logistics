import type { NavigationContainerRef } from "@react-navigation/native";
import type { MainTabParamList } from "@/navigation/AppNavigator";

type PushData = Record<string, unknown> | undefined;

export function navigateFromPushNotification(
  navigationRef: NavigationContainerRef<MainTabParamList> | null,
  data: PushData
): void {
  if (!navigationRef?.isReady() || !data) return;

  if (data.type === "message" && typeof data.conversationId === "string") {
    navigationRef.navigate("MessagesTab", {
      screen: "ChatThread",
      params: {
        conversationId: data.conversationId,
        title: "Message",
      },
    });
    return;
  }

  const screen = typeof data.screen === "string" ? data.screen : null;

  switch (screen) {
    case "Tasks":
      navigationRef.navigate("MoreTab", { screen: "Tasks" });
      break;
    case "Leave":
      navigationRef.navigate("MoreTab", { screen: "Leave" });
      break;
    case "Timecard":
      navigationRef.navigate("MoreTab", { screen: "Timecard" });
      break;
    case "ShiftsTab":
      navigationRef.navigate("ShiftsTab");
      break;
    case "MyRoster":
      navigationRef.navigate("ShiftsTab", { screen: "MyRoster" });
      break;
    case "OpenTab":
      navigationRef.navigate("OpenTab");
      break;
    case "MessagesTab":
      navigationRef.navigate("MessagesTab");
      break;
    case "HomeTab":
    default:
      navigationRef.navigate("HomeTab");
      break;
  }
}
