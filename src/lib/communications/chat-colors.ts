export const CHAT_ACCENT_COLORS = [
  { slug: "orange", label: "Orange", hex: "#ea580c", bgClass: "bg-orange/15", borderClass: "border-orange/40" },
  { slug: "teal", label: "Teal", hex: "#0d9488", bgClass: "bg-teal-100", borderClass: "border-teal-300" },
  { slug: "blue", label: "Blue", hex: "#2563eb", bgClass: "bg-blue-100", borderClass: "border-blue-300" },
  { slug: "violet", label: "Violet", hex: "#7c3aed", bgClass: "bg-violet-100", borderClass: "border-violet-300" },
  { slug: "rose", label: "Rose", hex: "#e11d48", bgClass: "bg-rose-100", borderClass: "border-rose-300" },
  { slug: "amber", label: "Amber", hex: "#d97706", bgClass: "bg-amber-100", borderClass: "border-amber-300" },
  { slug: "emerald", label: "Green", hex: "#059669", bgClass: "bg-emerald-100", borderClass: "border-emerald-300" },
] as const;

export type ChatAccentColorSlug = (typeof CHAT_ACCENT_COLORS)[number]["slug"];

export function isChatAccentColorSlug(value: string): value is ChatAccentColorSlug {
  return CHAT_ACCENT_COLORS.some((color) => color.slug === value);
}

export function chatAccentStyles(slug: string | null | undefined): {
  bgClass: string;
  borderClass: string;
  dotClass: string;
} {
  const match = CHAT_ACCENT_COLORS.find((color) => color.slug === slug);
  if (!match) {
    return {
      bgClass: "",
      borderClass: "border-border",
      dotClass: "bg-slate-300",
    };
  }
  return {
    bgClass: match.bgClass,
    borderClass: match.borderClass,
    dotClass: "",
  };
}

export function chatAccentDotStyle(slug: string | null | undefined): string | undefined {
  const match = CHAT_ACCENT_COLORS.find((color) => color.slug === slug);
  return match?.hex;
}
