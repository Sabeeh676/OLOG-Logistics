import { Platform, type TextStyle, type ViewStyle } from "react-native";

/** Matches web `globals.css` — navy, orange, canvas. */
export const colors = {
  navy: "#0b1b3d",
  navyMuted: "#132952",
  orange: "#ff6b00",
  orangeHover: "#e66000",
  orangeLight: "#fff4eb",
  canvas: "#f8fafc",
  white: "#ffffff",
  foreground: "#0f172a",
  muted: "#64748b",
  mutedBg: "#f1f5f9",
  border: "#e2e8f0",
  danger: "#dc2626",
  dangerBg: "#fef2f2",
  success: "#059669",
  successBg: "#ecfdf5",
  warning: "#d97706",
  warningBg: "#fffbeb",
  info: "#2563eb",
  infoBg: "#eff6ff",
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
};

export const radii = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  full: 999,
};

export const typography = {
  hero: { fontSize: 28, fontWeight: "700" as TextStyle["fontWeight"] },
  title: { fontSize: 22, fontWeight: "700" as TextStyle["fontWeight"] },
  heading: { fontSize: 17, fontWeight: "600" as TextStyle["fontWeight"] },
  body: { fontSize: 15, fontWeight: "400" as TextStyle["fontWeight"] },
  caption: { fontSize: 13, fontWeight: "400" as TextStyle["fontWeight"] },
  label: {
    fontSize: 11,
    fontWeight: "600" as TextStyle["fontWeight"],
    letterSpacing: 0.6,
    textTransform: "uppercase" as TextStyle["textTransform"],
  },
};

export function cardShadow(elevated = false): ViewStyle {
  return Platform.select({
    ios: {
      shadowColor: colors.navy,
      shadowOffset: { width: 0, height: elevated ? 6 : 2 },
      shadowOpacity: elevated ? 0.12 : 0.06,
      shadowRadius: elevated ? 12 : 6,
    },
    android: {
      elevation: elevated ? 4 : 2,
    },
    default: {},
  }) as ViewStyle;
}

export const layout = {
  screen: {
    flex: 1,
    backgroundColor: colors.canvas,
  } satisfies ViewStyle,
  screenContent: {
    paddingBottom: spacing.xxxl,
  } satisfies ViewStyle,
  section: {
    paddingHorizontal: spacing.xl,
    marginBottom: spacing.xl,
  } satisfies ViewStyle,
};
