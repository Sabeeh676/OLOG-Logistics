export const GAS_LEVEL_VALUES = [
  "EMPTY",
  "QUARTER",
  "HALF",
  "THREE_QUARTER",
  "FULL",
] as const;

export type GasLevel = (typeof GAS_LEVEL_VALUES)[number];

export const GAS_LEVEL_OPTIONS: Array<{ value: GasLevel; label: string }> = [
  { value: "EMPTY", label: "Empty" },
  { value: "QUARTER", label: "1/4" },
  { value: "HALF", label: "Half" },
  { value: "THREE_QUARTER", label: "3/4" },
  { value: "FULL", label: "Full" },
];

export function formatGasLevel(value: string | null | undefined): string {
  if (!value) return "—";
  const option = GAS_LEVEL_OPTIONS.find((row) => row.value === value);
  return option?.label ?? value;
}

export function isValidGasLevel(value: string): value is GasLevel {
  return (GAS_LEVEL_VALUES as readonly string[]).includes(value);
}
