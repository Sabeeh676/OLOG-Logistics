export const INSPECTION_CHECKLIST_ITEMS = [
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

export const GAS_LEVEL_OPTIONS = [
  { value: "EMPTY", label: "Empty" },
  { value: "QUARTER", label: "1/4" },
  { value: "HALF", label: "Half" },
  { value: "THREE_QUARTER", label: "3/4" },
  { value: "FULL", label: "Full" },
] as const;

export type GasLevel = (typeof GAS_LEVEL_OPTIONS)[number]["value"];
