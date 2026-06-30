export type LicenseComplianceBucket =
  | "EXPIRED"
  | "WITHIN_30_DAYS"
  | "WITHIN_60_DAYS"
  | "WITHIN_90_DAYS"
  | "VALID";

export const LICENSE_BUCKET_LABELS: Record<LicenseComplianceBucket, string> = {
  EXPIRED: "Expired",
  WITHIN_30_DAYS: "Expires within 30 days",
  WITHIN_60_DAYS: "Expires within 60 days",
  WITHIN_90_DAYS: "Expires within 90 days",
  VALID: "Valid (90+ days)",
};

export type DocumentExpiryBucket =
  | "EXPIRED"
  | "WITHIN_30_DAYS"
  | "WITHIN_60_DAYS"
  | "WITHIN_90_DAYS";

export const DOCUMENT_EXPIRY_BUCKET_LABELS: Record<DocumentExpiryBucket, string> = {
  EXPIRED: "Expired",
  WITHIN_30_DAYS: "Expiring in 30 days",
  WITHIN_60_DAYS: "Expiring in 60 days",
  WITHIN_90_DAYS: "Expiring in 90 days",
};

export type ExpiringDocumentRow = {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  title: string;
  category: string;
  expiresAt: string;
  bucket: DocumentExpiryBucket;
  daysUntilExpiration: number;
};

export type DocumentExpiryReportResult = {
  summary: Record<DocumentExpiryBucket, number>;
  rows: ExpiringDocumentRow[];
};

export type DocumentExpiryReportResponse = DocumentExpiryReportResult & {
  generatedAt: string;
};
