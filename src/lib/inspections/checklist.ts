/** Client DVIR checklist — shared by web and mobile. */
export const INSPECTION_CHECKLIST_ITEMS = [
  { key: "gasFullOk", label: "Gas full?" },
  { key: "tiresOk", label: "Tires" },
  { key: "lightsOk", label: "Headlights and taillights working" },
  { key: "signalsOk", label: "Signals working" },
  { key: "seatbeltOk", label: "Seatbelt functional" },
  { key: "fluidsOk", label: "All fluids (oil, coolant, wiper fluid)" },
  { key: "wipersOk", label: "Wipers work?" },
  { key: "mirrorsOk", label: "Mirrors operational and not broken" },
  { key: "windshieldOk", label: "Windshield has no cracks" },
  { key: "rearCameraOk", label: "Rear camera works" },
  { key: "doorsOk", label: "Sliding and rear door operational" },
] as const;

export type InspectionChecklistKey = (typeof INSPECTION_CHECKLIST_ITEMS)[number]["key"];

export type InspectionChecklistValues = Record<InspectionChecklistKey, boolean>;

export const DEFAULT_INSPECTION_CHECKLIST: InspectionChecklistValues = {
  gasFullOk: true,
  tiresOk: true,
  lightsOk: true,
  signalsOk: true,
  seatbeltOk: true,
  fluidsOk: true,
  wipersOk: true,
  mirrorsOk: true,
  windshieldOk: true,
  rearCameraOk: true,
  doorsOk: true,
};

const SAFETY_CRITICAL_KEYS: InspectionChecklistKey[] = [
  "tiresOk",
  "lightsOk",
  "seatbeltOk",
  "windshieldOk",
  "doorsOk",
];

export function hasChecklistFailure(values: InspectionChecklistValues): boolean {
  return INSPECTION_CHECKLIST_ITEMS.some((item) => !values[item.key]);
}

export function hasSafetyCriticalFailure(values: InspectionChecklistValues): boolean {
  return SAFETY_CRITICAL_KEYS.some((key) => !values[key]);
}

export function pickChecklistValues(
  source: Partial<InspectionChecklistValues> | null | undefined
): InspectionChecklistValues {
  const values = { ...DEFAULT_INSPECTION_CHECKLIST };
  if (!source) return values;

  for (const item of INSPECTION_CHECKLIST_ITEMS) {
    if (typeof source[item.key] === "boolean") {
      values[item.key] = source[item.key] as boolean;
    }
  }

  return values;
}
