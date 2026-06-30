import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { APP_NAME } from "@/constants/branding";
import { colors, spacing, typography } from "@/theme";

type ScreenHeaderProps = {
  title: string;
  subtitle?: string;
  right?: ReactNode;
  /** Navy hero bar matching the web dashboard sidebar. */
  variant?: "hero" | "plain";
  eyebrow?: string;
};

export function ScreenHeader({
  title,
  subtitle,
  right,
  variant = "hero",
  eyebrow,
}: ScreenHeaderProps) {
  const isHero = variant === "hero";

  return (
    <View style={[styles.header, isHero ? styles.hero : styles.plain]}>
      {isHero ? <View style={styles.heroAccent} /> : null}
      <View style={styles.inner}>
        <View style={styles.textBlock}>
          {eyebrow ? (
            <Text style={[styles.eyebrow, isHero && styles.eyebrowHero]}>
              {eyebrow}
            </Text>
          ) : isHero ? (
            <Text style={styles.eyebrowHero}>{APP_NAME}</Text>
          ) : null}
          <Text style={[styles.title, isHero && styles.titleHero]}>{title}</Text>
          {subtitle ? (
            <Text style={[styles.subtitle, isHero && styles.subtitleHero]}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {right}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingTop: 56,
    paddingBottom: spacing.xl,
    marginBottom: spacing.lg,
  },
  hero: {
    backgroundColor: colors.navy,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    overflow: "hidden",
  },
  plain: {
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingBottom: spacing.lg,
  },
  heroAccent: {
    position: "absolute",
    top: 0,
    right: 0,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: colors.orange,
    opacity: 0.12,
    transform: [{ translateX: 40 }, { translateY: -50 }],
  },
  inner: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    paddingHorizontal: spacing.xl,
  },
  textBlock: {
    flex: 1,
    paddingRight: spacing.md,
  },
  eyebrow: {
    ...typography.label,
    color: colors.muted,
    marginBottom: spacing.xs,
  },
  eyebrowHero: {
    ...typography.label,
    color: colors.orange,
    marginBottom: spacing.xs,
  },
  title: {
    ...typography.title,
    color: colors.navy,
  },
  titleHero: {
    color: colors.white,
  },
  subtitle: {
    marginTop: spacing.xs,
    fontSize: 14,
    color: colors.muted,
  },
  subtitleHero: {
    color: "rgba(255,255,255,0.75)",
  },
});
