import { Pressable, StyleSheet, Text, View } from "react-native";
import { AppIcon } from "@/components/ui/AppIcon";
import {
  CARD_ICON_SIZE,
  CHEVRON_ICON,
  ICON_STROKE_WIDTH,
} from "@/constants/icons";
import type { AppIconComponent } from "@/constants/icons";
import { cardShadow, colors, radii, spacing } from "@/theme";

type ActionTileProps = {
  title: string;
  subtitle: string;
  icon: AppIconComponent;
  onPress: () => void;
};

export function ActionTile({ title, subtitle, icon, onPress }: ActionTileProps) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.tile, cardShadow(), pressed && styles.pressed]}
    >
      <View style={styles.iconWrap}>
        <AppIcon icon={icon} size={CARD_ICON_SIZE} color={colors.orange} />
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
  tile: {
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
    width: 44,
    height: 44,
    borderRadius: radii.md,
    backgroundColor: colors.orangeLight,
    alignItems: "center",
    justifyContent: "center",
  },
  textWrap: {
    flex: 1,
  },
  title: {
    fontSize: 15,
    fontWeight: "600",
    color: colors.navy,
  },
  subtitle: {
    marginTop: 2,
    fontSize: 13,
    color: colors.muted,
  },
  pressed: {
    opacity: 0.92,
  },
});
