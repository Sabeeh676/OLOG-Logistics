import { formatAppDate } from "@/lib/format/date";
import { getDocumentExpiryReport } from "@/lib/hr/document-expiry";
import {
  DOCUMENT_EXPIRY_BUCKET_LABELS,
  type DocumentExpiryReportResponse,
  type DocumentExpiryReportResult,
} from "@/lib/reports/types";

export type { DocumentExpiryBucket, DocumentExpiryReportResult } from "@/lib/reports/types";
export { DOCUMENT_EXPIRY_BUCKET_LABELS };

export async function getDocumentExpiryReportForApi(
  tenantId: string
): Promise<DocumentExpiryReportResponse> {
  const report = await getDocumentExpiryReport(tenantId);
  return {
    ...report,
    generatedAt: new Date().toISOString(),
  };
}

export function documentExpiryReportToCsv(
  report: DocumentExpiryReportResponse
): string {
  const header =
    "Employee Code,Employee Name,Document,Category,Expires,Bucket,Days Until";
  const lines = report.rows.map((row) =>
    [
      row.employeeCode,
      `"${row.employeeName.replace(/"/g, '""')}"`,
      `"${row.title.replace(/"/g, '""')}"`,
      row.category,
      formatAppDate(row.expiresAt),
      DOCUMENT_EXPIRY_BUCKET_LABELS[row.bucket],
      row.daysUntilExpiration,
    ].join(",")
  );
  return [header, ...lines].join("\n");
}
