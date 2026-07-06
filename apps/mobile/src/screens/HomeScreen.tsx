import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import { apiRequest } from "@/api/client";
import { ScreenHeader } from "@/components/ScreenHeader";
import { ActionTile } from "@/components/ui/ActionTile";
import { HOME_ACTION_ICONS } from "@/constants/icons";
import { Card } from "@/components/ui/Card";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { StatCard } from "@/components/ui/StatCard";
import type { MainTabParamList } from "@/navigation/AppNavigator";
import { colors, layout, spacing } from "@/theme";
import type { MobileHomeSummary, SessionUser } from "@/types/api";
import {
  canUseInspections,
  canUseLeave,
  canUseMobileTab,
  canUseOnboarding,
  canUseTasks,
  canUseTimecard,
  resolveCoordinatorAccess,
} from "@/auth/permissions";
import { ATTENDANCE_STATUS_LABELS } from "@/types/api";
import { formatShiftRange } from "@/utils/dates";
import { syncLiveLocationTracking } from "@/location/tracking";

type HomeScreenProps = {
  token: string;
  tenantId: string;
  user: SessionUser;
};

export function HomeScreen({ token, tenantId, user }: HomeScreenProps) {
  const navigation = useNavigation<BottomTabNavigationProp<MainTabParamList>>();
  const [summary, setSummary] = useState<MobileHomeSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const data = await apiRequest<MobileHomeSummary>("/api/v1/mobile/home", {
        token,
        tenantId,
      });
      setSummary(data);
      await syncLiveLocationTracking({
        token,
        tenantId,
        status: data.attendance.status,
        shiftId: data.attendance.activeShift?.id ?? null,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load dashboard.");
    }
  }, [token, tenantId]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void (async () => {
        setLoading(true);
        await load();
        if (active) setLoading(false);
      })();
      return () => {
        active = false;
      };
    }, [load])
  );

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.orange} />
      </View>
    );
  }

  const attendance = summary?.attendance;
  const coordinator = resolveCoordinatorAccess(user);
  const canDispatch =
    summary?.canDispatch ?? coordinator.canDispatch;
  const canTeamSchedule =
    summary?.canTeamSchedule ?? coordinator.canTeamSchedule;
  const statusColor =
    attendance?.status === "WORKING"
      ? colors.success
      : attendance?.status === "ON_BREAK"
        ? colors.orange
        : colors.muted;

  return (
    <ScrollView
      style={layout.screen}
      contentContainerStyle={layout.screenContent}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => void refresh()}
          tintColor={colors.orange}
        />
      }
    >
      <ScreenHeader
        title={`Hello, ${summary?.greetingName ?? user.name}`}
        subtitle={
          canDispatch || canTeamSchedule
            ? `${user.tenantName ?? "Your company"} · Coordinator`
            : user.tenantName ?? "Your company"
        }
      />

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {summary?.onboardingIncomplete && canUseOnboarding(user) ? (
        <Pressable
          style={styles.onboardingBanner}
          onPress={() =>
            navigation.navigate("MoreTab", { screen: "Onboarding" })
          }
        >
          <Text style={styles.onboardingTitle}>Complete your onboarding</Text>
          <Text style={styles.onboardingMeta}>
            {summary.onboardingRequiredCount > 0
              ? `${summary.onboardingCompletedCount}/${summary.onboardingRequiredCount} steps done — tap to finish`
              : "Upload documents and sign acknowledgments before your first shift."}
          </Text>
        </Pressable>
      ) : null}

      <View style={styles.statsRow}>
        <StatCard
          label="Today"
          value={
            attendance ? ATTENDANCE_STATUS_LABELS[attendance.status] : "—"
          }
          meta={`${summary?.hoursToday ?? 0} hrs worked`}
          valueColor={statusColor}
          accent="orange"
        />
        <StatCard
          label="Inbox"
          value={String(summary?.unreadCount ?? 0)}
          meta="unread messages"
          accent="navy"
        />
      </View>

        {canUseMobileTab(user, "shifts") ? (
          <View style={layout.section}>
            <SectionTitle title="Next shift" />
            {summary?.nextShift ? (
              <Card
                accent="orange"
                elevated
                onPress={() =>
                  navigation.navigate("ShiftsTab", {
                    screen: "ShiftDetail",
                    params: { shift: summary.nextShift! },
                  })
                }
              >
                <Text style={styles.cardTitle}>
                  {formatShiftRange(
                    summary.nextShift.startTime,
                    summary.nextShift.endTime
                  )}
                </Text>
                <Text style={styles.cardMeta}>
                  {summary.nextShift.depotName ??
                    summary.nextShift.location ??
                    "No location"}
                </Text>
              </Card>
            ) : (
              <Card>
                <Text style={styles.cardMeta}>No upcoming shift scheduled.</Text>
              </Card>
            )}
          </View>
        ) : null}

      <View style={layout.section}>
        <SectionTitle title="Quick actions" />
        <View style={styles.actions}>
          {canDispatch ? (
            <ActionTile
              title="Dispatch board"
              subtitle="Assign routes, drivers & trucks"
              icon={HOME_ACTION_ICONS.dispatch}
              onPress={() =>
                navigation.navigate("MoreTab", { screen: "DispatchBoard" })
              }
            />
          ) : null}
          {canTeamSchedule ? (
            <ActionTile
              title="Team schedule"
              subtitle="Manage the crew's shifts"
              icon={HOME_ACTION_ICONS.teamSchedule}
              onPress={() =>
                navigation.navigate("MoreTab", { screen: "TeamSchedule" })
              }
            />
          ) : null}
          {canUseMobileTab(user, "open") ? (
            <ActionTile
              title="Open shifts"
              subtitle={`${summary?.openShiftCount ?? 0} available to claim`}
              icon={HOME_ACTION_ICONS.openShifts}
              onPress={() => navigation.navigate("OpenTab")}
            />
          ) : null}
          {canUseMobileTab(user, "messages") ? (
            <ActionTile
              title="Messages"
              subtitle="Chat, groups & announcements"
              icon={HOME_ACTION_ICONS.messages}
              onPress={() => navigation.navigate("MessagesTab")}
            />
          ) : null}
          {canUseTimecard(user) ? (
            <ActionTile
              title="Timecard"
              subtitle="Clock in/out & breaks"
              icon={HOME_ACTION_ICONS.timecard}
              onPress={() =>
                navigation.navigate("MoreTab", { screen: "Timecard" })
              }
            />
          ) : null}
          {canUseTasks(user) ? (
            <ActionTile
              title="Tasks"
              subtitle={`${summary?.openTaskCount ?? 0} open assignments`}
              icon={HOME_ACTION_ICONS.tasks}
              onPress={() => navigation.navigate("MoreTab", { screen: "Tasks" })}
            />
          ) : null}
          {canUseInspections(user) ? (
            <ActionTile
              title="Inspections"
              subtitle="Pre/post trip DVIR"
              icon={HOME_ACTION_ICONS.inspections}
              onPress={() =>
                navigation.navigate("MoreTab", { screen: "Inspections" })
              }
            />
          ) : null}
          {canUseLeave(user) ? (
            <ActionTile
              title="Leave"
              subtitle="Balances and requests"
              icon={HOME_ACTION_ICONS.leave}
              onPress={() => navigation.navigate("MoreTab", { screen: "Leave" })}
            />
          ) : null}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.canvas,
  },
  error: {
    marginHorizontal: spacing.xl,
    marginBottom: spacing.md,
    color: colors.danger,
    fontSize: 14,
  },
  statsRow: {
    flexDirection: "row",
    gap: spacing.md,
    paddingHorizontal: spacing.xl,
    marginTop: -spacing.sm,
    marginBottom: spacing.xl,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: colors.navy,
  },
  cardMeta: {
    marginTop: 6,
    fontSize: 14,
    color: colors.muted,
    lineHeight: 20,
  },
  actions: {
    gap: spacing.md,
  },
  onboardingBanner: {
    marginHorizontal: spacing.xl,
    marginBottom: spacing.lg,
    backgroundColor: colors.warningBg,
    borderRadius: 16,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: "#fde68a",
  },
  onboardingTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.navy,
  },
  onboardingMeta: {
    marginTop: 4,
    fontSize: 13,
    color: colors.warning,
    lineHeight: 18,
  },
});
