export const CHAT_ACCENT_COLORS = [
  { slug: "orange", label: "Orange", hex: "#ea580c" },
  { slug: "teal", label: "Teal", hex: "#0d9488" },
  { slug: "blue", label: "Blue", hex: "#2563eb" },
  { slug: "violet", label: "Violet", hex: "#7c3aed" },
  { slug: "rose", label: "Rose", hex: "#e11d48" },
  { slug: "amber", label: "Amber", hex: "#d97706" },
  { slug: "emerald", label: "Green", hex: "#059669" },
] as const;

export type ChatAccentColorSlug = (typeof CHAT_ACCENT_COLORS)[number]["slug"];

export function chatAccentHex(slug: string | null | undefined): string | undefined {
  return CHAT_ACCENT_COLORS.find((color) => color.slug === slug)?.hex;
}
