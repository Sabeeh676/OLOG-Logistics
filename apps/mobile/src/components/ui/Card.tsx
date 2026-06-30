import type { ReactNode } from "react";
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { cardShadow, colors, radii, spacing } from "@/theme";

type CardProps = {
  children: ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  elevated?: boolean;
  accent?: "orange" | "navy" | "none";
};

export function Card({
  children,
  onPress,
  style,
  elevated = false,
  accent = "none",
}: CardProps) {
  const content = (
    <View
      style={[
        styles.card,
        cardShadow(elevated),
        accent === "orange" && styles.accentOrange,
        accent === "navy" && styles.accentNavy,
        style,
      ]}
    >
      {children}
    </View>
  );

  if (onPress) {
    return (
      <Pressable onPress={onPress} style={({ pressed }) => pressed && styles.pressed}>
        {content}
      </Pressable>
    );
  }

  return content;
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
  },
  accentOrange: {
    borderLeftWidth: 4,
    borderLeftColor: colors.orange,
  },
  accentNavy: {
    borderLeftWidth: 4,
    borderLeftColor: colors.navy,
  },
  pressed: {
    opacity: 0.92,
  },
});
