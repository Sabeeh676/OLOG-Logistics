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
