import { ScrollView, StyleSheet, View } from "react-native";
import { ScreenHeader } from "@/components/ScreenHeader";
import { Button } from "@/components/ui/Button";
import { ListRow } from "@/components/ui/ListRow";
import { MORE_MENU_ICONS } from "@/constants/icons";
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
  onLogout,
}: MoreMenuScreenProps) {
  return (
    <ScrollView style={layout.screen} contentContainerStyle={layout.screenContent}>
      <ScreenHeader
        title="More"
        subtitle={`${user.name} · ${user.tenantName ?? "Your company"}`}
      />

      <View style={[layout.section, styles.menu]}>
        <ListRow
          title="Timecard"
          subtitle="Clock in/out, breaks, timesheets"
          icon={MORE_MENU_ICONS.timecard}
          onPress={onOpenTimecard}
        />
        <ListRow
          title="Leave"
          subtitle="Balances and time-off requests"
          icon={MORE_MENU_ICONS.leave}
          onPress={onOpenLeave}
        />
        <ListRow
          title="Availability"
          subtitle="When you cannot work — blocks shift conflicts"
          icon={MORE_MENU_ICONS.availability}
          onPress={onOpenAvailability}
        />
        <ListRow
          title="Onboarding"
          subtitle="HR documents and policy acknowledgments"
          icon={MORE_MENU_ICONS.onboarding}
          onPress={onOpenOnboarding}
        />
        <ListRow
          title="Tasks"
          subtitle="Assigned work and checklists"
          icon={MORE_MENU_ICONS.tasks}
          onPress={onOpenTasks}
        />
        <ListRow
          title="Inspections"
          subtitle="Pre/post trip vehicle DVIR"
          icon={MORE_MENU_ICONS.inspections}
          onPress={onOpenInspections}
        />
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
