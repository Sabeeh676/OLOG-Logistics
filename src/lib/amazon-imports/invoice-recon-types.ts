/** Client-safe invoice recon types (no Prisma / Node-only imports). */

export type InvoiceReconFileSlot = "wst" | "capacity" | "revenue" | "fantastic";

export type InvoiceReconFileStatus = {
  status: "ok" | "not_available" | "failed";
  text?: string;
  name?: string;
  mime?: string;
  invoiceNumber?: string;
};

export type InvoiceReconBundleMeta = {
  sunday: string;
  stationCode: string;
  weekLabel: string;
  files: Record<InvoiceReconFileSlot, InvoiceReconFileStatus>;
  fileCaptureIds?: Record<string, string>;
};

export type InvoiceReconSummary = {
  id: string;
  importedAt: string;
  sunday: string;
  stationCode: string;
  weekLabel: string;
  summary: string;
  slots: InvoiceReconFileStatus[];
  wstCaptureId: string | null;
};

export const SLOT_LABELS: Record<InvoiceReconFileSlot, string> = {
  wst: "Work Summary zip",
  capacity: "Capacity Reliability",
  revenue: "Revenue invoice",
  fantastic: "FANTASTIC invoice",
};

export function parseInvoiceReconRaw(rawText: string | null): InvoiceReconBundleMeta | null {
  if (!rawText) return null;
  try {
    const body = JSON.parse(rawText) as InvoiceReconBundleMeta;
    if (!body?.sunday || !body.stationCode || !body.files) return null;
    return body;
  } catch {
    return null;
  }
}

export function buildInvoiceReconSummary(meta: InvoiceReconBundleMeta): string {
  const ok = (Object.keys(SLOT_LABELS) as InvoiceReconFileSlot[]).filter(
    (k) => meta.files[k]?.status === "ok"
  ).length;
  return `Invoice recon ${meta.stationCode} (${meta.weekLabel}): ${ok} of 4 files saved.`;
}