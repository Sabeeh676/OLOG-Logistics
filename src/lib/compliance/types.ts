export type LicenseAlertWindow =
  | "EXPIRED"
  | "WITHIN_7_DAYS"
  | "WITHIN_30_DAYS"
  | "WITHIN_60_DAYS"
  | "WITHIN_90_DAYS";

export const LICENSE_ALERT_WINDOW_LABELS: Record<LicenseAlertWindow, string> = {
  EXPIRED: "Expired",
  WITHIN_7_DAYS: "Expires within 7 days",
  WITHIN_30_DAYS: "Expires within 30 days",
  WITHIN_60_DAYS: "Expires within 60 days",
  WITHIN_90_DAYS: "Expires within 90 days",
};

export type LicenseAlertTracking = {
  expirationDate: string;
  sentWindows: Partial<Record<LicenseAlertWindow, string>>;
};
