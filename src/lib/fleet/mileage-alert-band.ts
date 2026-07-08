export type MileageAlertBand = "GREEN" | "BLUE" | "YELLOW" | "RED";

export const MILEAGE_ALERT_BAND_THRESHOLDS = {
  greenMin: 5000,
  blueMin: 3000,
  yellowMin: 1000,
} as const;

/** Miles-until-due color bands requested by client. */
export function resolveMileageAlertBand(milesRemaining: number): MileageAlertBand {
  if (milesRemaining <= MILEAGE_ALERT_BAND_THRESHOLDS.yellowMin) {
    return "RED";
  }

  if (milesRemaining <= MILEAGE_ALERT_BAND_THRESHOLDS.blueMin) {
    return "YELLOW";
  }

  if (milesRemaining <= MILEAGE_ALERT_BAND_THRESHOLDS.greenMin) {
    return "BLUE";
  }

  return "GREEN";
}

export const MILEAGE_ALERT_BAND_LABELS: Record<MileageAlertBand, string> = {
  GREEN: "OK — more than 5,000 mi",
  BLUE: "3,000–5,000 mi remaining",
  YELLOW: "1,000–3,000 mi remaining",
  RED: "Within 1,000 mi / overdue",
};

export const MILEAGE_ALERT_BAND_CLASSES: Record<MileageAlertBand, string> = {
  GREEN: "bg-emerald-50 text-emerald-800",
  BLUE: "bg-blue-50 text-blue-800",
  YELLOW: "bg-amber-100 text-amber-900",
  RED: "bg-red-50 text-red-700",
};

export const MILEAGE_ALERT_BAND_ROW_CLASSES: Record<MileageAlertBand, string> = {
  GREEN: "bg-emerald-50/40",
  BLUE: "bg-blue-50/40",
  YELLOW: "bg-amber-50/50",
  RED: "bg-red-50/50",
};

export const MILEAGE_ALERT_BAND_PRIORITY: Record<MileageAlertBand, number> = {
  RED: 0,
  YELLOW: 1,
  BLUE: 2,
  GREEN: 3,
};
