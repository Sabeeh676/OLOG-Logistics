import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Platform, StyleSheet } from "react-native";
import { HomeScreen } from "@/screens/HomeScreen";
import { MyShiftsScreen } from "@/screens/MyShiftsScreen";
import { MyRosterScreen } from "@/screens/MyRosterScreen";
import { ShiftDetailScreen } from "@/screens/ShiftDetailScreen";
import { OpenShiftsScreen } from "@/screens/OpenShiftsScreen";
import { ShiftSwapScreen } from "@/screens/ShiftSwapScreen";
import { EmployeeTeamScheduleScreen } from "@/screens/EmployeeTeamScheduleScreen";
import { MessagesHubScreen } from "@/screens/MessagesHubScreen";
import { ChatThreadScreen } from "@/screens/ChatThreadScreen";
import { AnnouncementDetailScreen } from "@/screens/AnnouncementDetailScreen";
import { CreateGroupChatScreen } from "@/screens/CreateGroupChatScreen";
import { MoreMenuScreen } from "@/screens/MoreMenuScreen";
import { TimecardScreen } from "@/screens/TimecardScreen";
import { LeaveScreen } from "@/screens/LeaveScreen";
import { TasksScreen } from "@/screens/TasksScreen";
import { InspectionsScreen } from "@/screens/InspectionsScreen";
import { NewInspectionScreen } from "@/screens/NewInspectionScreen";
import { AvailabilityScreen } from "@/screens/AvailabilityScreen";
import { OnboardingScreen } from "@/screens/OnboardingScreen";
import { DispatchBoardScreen } from "@/screens/DispatchBoardScreen";
import { TeamScheduleScreen } from "@/screens/TeamScheduleScreen";
import { PerformanceScreen } from "@/screens/PerformanceScreen";
import { usePunchQueueSync } from "@/hooks/usePunchQueueSync";
import { canUseMobileTab } from "@/auth/permissions";
import { colors, spacing } from "@/theme";
import type { DriverShift, SessionUser } from "@/types/api";

export type ShiftsStackParamList = {
  MyShifts: undefined;
  MyRoster: undefined;
  ShiftDetail: { shift: DriverShift };
  TeamSchedule: undefined;
  ShiftSwap: { targetShiftId?: string; myShiftId?: string } | undefined;
};

export type MessagesStackParamList = {
  MessagesHub: undefined;
  ChatThread: {
    conversationId: string;
    title: string;
    conversationType?: "DIRECT" | "GROUP" | "LOCATION";
    memberCount?: number;
    adminOnlyPost?: boolean;
    canPostMessage?: boolean;
  };
  AnnouncementDetail: { announcementId: string };
  CreateGroupChat: undefined;
};

export type MoreStackParamList = {
  MoreMenu: undefined;
  Timecard: undefined;
  Leave: undefined;
  Availability: undefined;
  Onboarding: undefined;
  Tasks: undefined;
  Inspections: undefined;
  NewInspection: undefined;
  TeamSchedule: undefined;
  DispatchBoard: undefined;
  Performance: undefined;
};

export type MainTabParamList = {
  HomeTab: undefined;
  ShiftsTab: undefined | { screen?: keyof ShiftsStackParamList; params?: object };
  OpenTab: undefined;
  MessagesTab: undefined | { screen?: keyof MessagesStackParamList; params?: object };
  MoreTab: undefined | { screen?: keyof MoreStackParamList; params?: object };
};

import { TAB_ICONS, TAB_ICON_SIZE, ICON_STROKE_WIDTH } from "@/constants/icons";

const ShiftsStack = createNativeStackNavigator<ShiftsStackParamList>();
const MessagesStack = createNativeStackNavigator<MessagesStackParamList>();
const MoreStack = createNativeStackNavigator<MoreStackParamList>();
const Tab = createBottomTabNavigator<MainTabParamList>();

type AppNavigatorProps = {
  token: string;
  tenantId: string;
  user: SessionUser;
  onLogout: () => void;
};

function ShiftsStackNavigator({
  token,
  tenantId,
  user,
}: Omit<AppNavigatorProps, "onLogout">) {
  return (
    <ShiftsStack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: colors.navy },
        headerTintColor: colors.white,
        headerTitleStyle: { fontWeight: "600" },
      }}
    >
      <ShiftsStack.Screen name="MyShifts" options={{ headerShown: false }}>
        {({ navigation }) => (
          <MyShiftsScreen
            token={token}
            tenantId={tenantId}
            user={user}
            onOpenShift={(shift) =>
              navigation.navigate("ShiftDetail", { shift })
            }
            onOpenShiftSwap={() => navigation.navigate("ShiftSwap", undefined)}
            onOpenTeamSchedule={() => navigation.navigate("TeamSchedule")}
            onOpenRoster={() => navigation.navigate("MyRoster")}
          />
        )}
      </ShiftsStack.Screen>
      <ShiftsStack.Screen name="MyRoster" options={{ headerShown: false }}>
        {({ navigation }) => (
          <MyRosterScreen
            token={token}
            tenantId={tenantId}
            user={user}
          />
        )}
      </ShiftsStack.Screen>
      <ShiftsStack.Screen
        name="ShiftDetail"
        options={{ title: "Shift details" }}
      >
        {({ route, navigation }) => (
          <ShiftDetailScreen
            shift={route.params.shift}
            token={token}
            tenantId={tenantId}
            onBack={() => navigation.goBack()}
          />
        )}
      </ShiftsStack.Screen>
      <ShiftsStack.Screen name="TeamSchedule" options={{ headerShown: false }}>
        {({ navigation }) => (
          <EmployeeTeamScheduleScreen
            token={token}
            tenantId={tenantId}
            onBack={() => navigation.goBack()}
            onRequestSwap={(targetShiftId) =>
              navigation.navigate("ShiftSwap", { targetShiftId })
            }
          />
        )}
      </ShiftsStack.Screen>
      <ShiftsStack.Screen name="ShiftSwap" options={{ headerShown: false }}>
        {({ navigation, route }) => (
          <ShiftSwapScreen
            token={token}
            tenantId={tenantId}
            initialTargetShiftId={route.params?.targetShiftId}
            initialMyShiftId={route.params?.myShiftId}
            onBack={() => navigation.goBack()}
          />
        )}
      </ShiftsStack.Screen>
    </ShiftsStack.Navigator>
  );
}

function MessagesStackNavigator({
  token,
  tenantId,
  user,
}: Pick<AppNavigatorProps, "token" | "tenantId" | "user">) {
  return (
    <MessagesStack.Navigator screenOptions={{ headerShown: false }}>
      <MessagesStack.Screen name="MessagesHub">
        {({ navigation }) => (
          <MessagesHubScreen
            token={token}
            tenantId={tenantId}
            onOpenChat={(conversationId, title, meta) =>
              navigation.navigate("ChatThread", {
                conversationId,
                title,
                conversationType: meta?.type,
                memberCount: meta?.memberCount,
                adminOnlyPost: meta?.adminOnlyPost,
                canPostMessage: meta?.canPostMessage,
              })
            }
            onOpenAnnouncement={(announcementId) =>
              navigation.navigate("AnnouncementDetail", { announcementId })
            }
            onCreateGroup={() => navigation.navigate("CreateGroupChat")}
          />
        )}
      </MessagesStack.Screen>
      <MessagesStack.Screen name="ChatThread">
        {({ route, navigation }) => (
          <ChatThreadScreen
            conversationId={route.params.conversationId}
            title={route.params.title}
            conversationType={route.params.conversationType}
            memberCount={route.params.memberCount}
            adminOnlyPost={route.params.adminOnlyPost}
            canPostMessage={route.params.canPostMessage}
            token={token}
            tenantId={tenantId}
            onBack={() => navigation.goBack()}
          />
        )}
      </MessagesStack.Screen>
      <MessagesStack.Screen name="AnnouncementDetail">
        {({ route, navigation }) => (
          <AnnouncementDetailScreen
            announcementId={route.params.announcementId}
            token={token}
            tenantId={tenantId}
            onBack={() => navigation.goBack()}
          />
        )}
      </MessagesStack.Screen>
      <MessagesStack.Screen name="CreateGroupChat">
        {({ navigation }) => (
          <CreateGroupChatScreen
            token={token}
            tenantId={tenantId}
            currentUserId={user.id}
            canLockMembership={
              user.role === "COMPANY_ADMIN" || user.role === "SUPERVISOR"
            }
            onBack={() => navigation.goBack()}
            onCreated={(conversation) => {
              navigation.replace("ChatThread", {
                conversationId: conversation.id,
                title: conversation.displayName,
                conversationType: conversation.type,
                memberCount: conversation.memberCount,
                adminOnlyPost: conversation.adminOnlyPost,
                canPostMessage: conversation.canPostMessage,
              });
            }}
          />
        )}
      </MessagesStack.Screen>
    </MessagesStack.Navigator>
  );
}

function MoreStackNavigator({
  token,
  tenantId,
  user,
  onLogout,
}: AppNavigatorProps) {
  return (
    <MoreStack.Navigator screenOptions={{ headerShown: false }}>
      <MoreStack.Screen name="MoreMenu">
        {({ navigation }) => (
          <MoreMenuScreen
            user={user}
            onOpenTimecard={() => navigation.navigate("Timecard")}
            onOpenLeave={() => navigation.navigate("Leave")}
            onOpenAvailability={() => navigation.navigate("Availability")}
            onOpenOnboarding={() => navigation.navigate("Onboarding")}
            onOpenTasks={() => navigation.navigate("Tasks")}
            onOpenInspections={() => navigation.navigate("Inspections")}
            onOpenPerformance={() => navigation.navigate("Performance")}
            onLogout={onLogout}
          />
        )}
      </MoreStack.Screen>
      <MoreStack.Screen name="Timecard">
        {() => <TimecardScreen token={token} tenantId={tenantId} user={user} />}
      </MoreStack.Screen>
      <MoreStack.Screen name="Leave">
        {() => <LeaveScreen token={token} tenantId={tenantId} user={user} />}
      </MoreStack.Screen>
      <MoreStack.Screen name="Availability">
        {() => <AvailabilityScreen token={token} tenantId={tenantId} user={user} />}
      </MoreStack.Screen>
      <MoreStack.Screen name="Onboarding">
        {() => <OnboardingScreen token={token} tenantId={tenantId} user={user} />}
      </MoreStack.Screen>
      <MoreStack.Screen name="Tasks">
        {() => <TasksScreen token={token} tenantId={tenantId} user={user} />}
      </MoreStack.Screen>
      <MoreStack.Screen name="Inspections">
        {({ navigation }) => (
          <InspectionsScreen
            token={token}
            tenantId={tenantId}
            onNewInspection={() => navigation.navigate("NewInspection")}
          />
        )}
      </MoreStack.Screen>
      <MoreStack.Screen name="NewInspection">
        {({ navigation }) => (
          <NewInspectionScreen
            token={token}
            tenantId={tenantId}
            inspectorName={user.name}
            onBack={() => navigation.goBack()}
            onSubmitted={() => navigation.navigate("Inspections")}
          />
        )}
      </MoreStack.Screen>
      <MoreStack.Screen name="TeamSchedule" options={{ headerShown: false }}>
        {({ navigation }) => (
          <TeamScheduleScreen
            token={token}
            tenantId={tenantId}
            onBack={() => navigation.goBack()}
          />
        )}
      </MoreStack.Screen>
      <MoreStack.Screen name="DispatchBoard" options={{ headerShown: false }}>
        {({ navigation }) => (
          <DispatchBoardScreen
            token={token}
            tenantId={tenantId}
            onBack={() => navigation.goBack()}
          />
        )}
      </MoreStack.Screen>
      <MoreStack.Screen name="Performance" options={{ headerShown: false }}>
        {() => <PerformanceScreen token={token} tenantId={tenantId} />}
      </MoreStack.Screen>
    </MoreStack.Navigator>
  );
}

export function AppNavigator(props: AppNavigatorProps) {
  const { token, tenantId, user } = props;
  usePunchQueueSync(token, tenantId);

  const showShifts = canUseMobileTab(user, "shifts");
  const showOpen = canUseMobileTab(user, "open");
  const showMessages = canUseMobileTab(user, "messages");
  const showMore = canUseMobileTab(user, "more");

  return (
    <Tab.Navigator
      initialRouteName="HomeTab"
      screenOptions={({ route }) => {
        const TabIcon = TAB_ICONS[route.name as keyof MainTabParamList];
        return {
          headerShown: false,
          tabBarActiveTintColor: colors.orange,
          tabBarInactiveTintColor: colors.muted,
          tabBarStyle: styles.tabBar,
          tabBarLabelStyle: styles.tabLabel,
          tabBarIcon: ({ color }) => (
            <TabIcon
              size={TAB_ICON_SIZE}
              color={color}
              strokeWidth={ICON_STROKE_WIDTH}
            />
          ),
        };
      }}
    >
      <Tab.Screen name="HomeTab" options={{ title: "Home" }}>
        {() => <HomeScreen token={token} tenantId={tenantId} user={user} />}
      </Tab.Screen>
      {showShifts ? (
        <Tab.Screen name="ShiftsTab" options={{ title: "Shifts" }}>
          {() => <ShiftsStackNavigator {...props} />}
        </Tab.Screen>
      ) : null}
      {showOpen ? (
        <Tab.Screen name="OpenTab" options={{ title: "Open" }}>
          {() => <OpenShiftsScreen token={token} tenantId={tenantId} />}
        </Tab.Screen>
      ) : null}
      {showMessages ? (
        <Tab.Screen name="MessagesTab" options={{ title: "Messages" }}>
          {() => <MessagesStackNavigator token={token} tenantId={tenantId} user={user} />}
        </Tab.Screen>
      ) : null}
      {showMore ? (
        <Tab.Screen name="MoreTab" options={{ title: "More" }}>
          {() => <MoreStackNavigator {...props} />}
        </Tab.Screen>
      ) : null}
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: colors.white,
    borderTopColor: colors.border,
    borderTopWidth: 1,
    height: Platform.OS === "ios" ? 88 : 64,
    paddingTop: spacing.sm,
    paddingBottom: Platform.OS === "ios" ? 24 : spacing.sm,
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: "600",
    marginTop: 2,
  },
});
