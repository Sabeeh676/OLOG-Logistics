import { ScrollView, StyleSheet, View } from "react-native";
import { ScreenHeader } from "@/components/ScreenHeader";
import { Button } from "@/components/ui/Button";
import { ListRow } from "@/components/ui/ListRow";
import { MORE_MENU_ICONS } from "@/constants/icons";
import {
  canUseAvailability,
  canUseInspections,
  canUseLeave,
  canUseOnboarding,
  canUsePerformance,
  canUseTasks,
  canUseTimecard,
} from "@/auth/permissions";
import { layout, spacing } from "@/theme";
import type { SessionUser } from "@/types/api";

type MoreMenuScreenProps = {
  user: SessionUser;
  onOpenTimecard: () => void;
  onOpenLeave: () => void;
  onOpenAvailability: () => void;
  onOpenOnboarding: () => void;
  onOpenTasks: () => void;
  onOpenInspections: () => void;
  onOpenPerformance: () => void;
  onLogout: () => void;
};

export function MoreMenuScreen({
  user,
  onOpenTimecard,
  onOpenLeave,
  onOpenAvailability,
  onOpenOnboarding,
  onOpenTasks,
  onOpenInspections,
  onOpenPerformance,
  onLogout,
}: MoreMenuScreenProps) {
  const items = [
    canUseTimecard(user)
      ? {
          key: "timecard",
          title: "Timecard",
          subtitle: "Clock in/out, breaks, timesheets",
          icon: MORE_MENU_ICONS.timecard,
          onPress: onOpenTimecard,
        }
      : null,
    canUseLeave(user)
      ? {
          key: "leave",
          title: "Leave",
          subtitle: "Balances and time-off requests",
          icon: MORE_MENU_ICONS.leave,
          onPress: onOpenLeave,
        }
      : null,
    canUseAvailability(user)
      ? {
          key: "availability",
          title: "Availability",
          subtitle: "When you cannot work — blocks shift conflicts",
          icon: MORE_MENU_ICONS.availability,
          onPress: onOpenAvailability,
        }
      : null,
    canUseOnboarding(user)
      ? {
          key: "onboarding",
          title: "Onboarding",
          subtitle: "HR documents and policy acknowledgments",
          icon: MORE_MENU_ICONS.onboarding,
          onPress: onOpenOnboarding,
        }
      : null,
    canUseTasks(user)
      ? {
          key: "tasks",
          title: "Tasks",
          subtitle: "Assigned work and checklists",
          icon: MORE_MENU_ICONS.tasks,
          onPress: onOpenTasks,
        }
      : null,
    canUseInspections(user)
      ? {
          key: "inspections",
          title: "Inspections",
          subtitle: "Pre/post trip vehicle DVIR",
          icon: MORE_MENU_ICONS.inspections,
          onPress: onOpenInspections,
        }
      : null,
    canUsePerformance(user)
      ? {
          key: "performance",
          title: "My Performance",
          subtitle: "Amazon weekly standing",
          icon: MORE_MENU_ICONS.performance,
          onPress: onOpenPerformance,
        }
      : null,
  ].filter(Boolean) as Array<{
    key: string;
    title: string;
    subtitle: string;
    icon: typeof MORE_MENU_ICONS.timecard;
    onPress: () => void;
  }>;

  return (
    <ScrollView style={layout.screen} contentContainerStyle={layout.screenContent}>
      <ScreenHeader
        title="More"
        subtitle={`${user.name} · ${user.tenantName ?? "Your company"}`}
      />

      <View style={[layout.section, styles.menu]}>
        {items.length === 0 ? (
          <ListRow
            title="No modules available"
            subtitle="Your administrator has not granted mobile field permissions for this account."
            icon={MORE_MENU_ICONS.tasks}
            onPress={() => undefined}
          />
        ) : (
          items.map((item) => (
            <ListRow
              key={item.key}
              title={item.title}
              subtitle={item.subtitle}
              icon={item.icon}
              onPress={item.onPress}
            />
          ))
        )}
      </View>

      <View style={styles.logoutWrap}>
        <Button label="Sign out" onPress={onLogout} variant="danger" />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  menu: {
    gap: spacing.md,
    marginTop: -spacing.sm,
  },
  logoutWrap: {
    paddingHorizontal: spacing.xl,
    marginTop: spacing.xxl,
  },
});
