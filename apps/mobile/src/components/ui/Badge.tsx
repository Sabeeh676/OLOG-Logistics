import { StyleSheet, Text, View } from "react-native";
import { colors, radii, spacing } from "@/theme";

type BadgeTone = "orange" | "navy" | "success" | "warning" | "danger" | "muted";

type BadgeProps = {
  label: string;
  tone?: BadgeTone;
};

const toneStyles: Record<
  BadgeTone,
  { bg: string; text: string; border: string }
> = {
  orange: { bg: colors.orangeLight, text: colors.orange, border: "#fed7aa" },
  navy: { bg: colors.mutedBg, text: colors.navy, border: colors.border },
  success: { bg: colors.successBg, text: colors.success, border: "#a7f3d0" },
  warning: { bg: colors.warningBg, text: colors.warning, border: "#fde68a" },
  danger: { bg: colors.dangerBg, text: colors.danger, border: "#fecaca" },
  muted: { bg: colors.mutedBg, text: colors.muted, border: colors.border },
};

export function Badge({ label, tone = "navy" }: BadgeProps) {
  const palette = toneStyles[tone];
  return (
    <View
      style={[
        styles.badge,
        { backgroundColor: palette.bg, borderColor: palette.border },
      ]}
    >
      <Text style={[styles.text, { color: palette.text }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: "flex-start",
    borderRadius: radii.full,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  text: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.4,
    textTransform: "uppercase",
  },
});
