import { AppIcon } from "@/components/ui/AppIcon";
import { CHEVRON_ICON, ICON_STROKE_WIDTH, LIST_ICON_SIZE } from "@/constants/icons";
import type { AppIconComponent } from "@/constants/icons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { cardShadow, colors, radii, spacing } from "@/theme";

type ListRowProps = {
  title: string;
  subtitle: string;
  icon: AppIconComponent;
  onPress: () => void;
};

export function ListRow({ title, subtitle, icon, onPress }: ListRowProps) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, cardShadow(), pressed && styles.pressed]}
    >
      <View style={styles.iconWrap}>
        <AppIcon icon={icon} size={LIST_ICON_SIZE} color={colors.muted} />
      </View>
      <View style={styles.textWrap}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.subtitle}>{subtitle}</Text>
      </View>
      <AppIcon
        icon={CHEVRON_ICON}
        size={22}
        color={colors.muted}
        strokeWidth={ICON_STROKE_WIDTH}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.md,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: radii.md,
    backgroundColor: colors.mutedBg,
    alignItems: "center",
    justifyContent: "center",
  },
  textWrap: {
    flex: 1,
  },
  title: {
    fontSize: 16,
    fontWeight: "600",
    color: colors.navy,
  },
  subtitle: {
    marginTop: 3,
    fontSize: 13,
    color: colors.muted,
    lineHeight: 18,
  },
  pressed: {
    opacity: 0.92,
  },
});
