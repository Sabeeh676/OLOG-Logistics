import { prisma } from "@/lib/prisma";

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

const SLOT_LABELS: Record<InvoiceReconFileSlot, string> = {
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

export async function loadLatestInvoiceRecon(tenantId: string): Promise<InvoiceReconSummary | null> {
  const row = await prisma.amazonImportCapture.findFirst({
    where: { tenantId, kind: "invoice_recon" },
    orderBy: { createdAt: "desc" },
  });
  if (!row?.rawText) return null;
  const meta = parseInvoiceReconRaw(row.rawText);
  if (!meta) return null;
  const slots = (Object.keys(SLOT_LABELS) as InvoiceReconFileSlot[]).map((key) => {
    const file = meta.files[key];
    return {
      status: file?.status || "failed",
      text:
        file?.status === "ok"
          ? file?.name || "Saved"
          : file?.text || SLOT_LABELS[key],
      name: file?.name,
    };
  });
  return {
    id: row.id,
    importedAt: row.createdAt.toISOString(),
    sunday: meta.sunday,
    stationCode: meta.stationCode,
    weekLabel: meta.weekLabel,
    summary: row.summary,
    slots,
    wstCaptureId: meta.fileCaptureIds?.wst ?? null,
  };
}

export function buildInvoiceReconSummary(meta: InvoiceReconBundleMeta): string {
  const ok = (Object.keys(SLOT_LABELS) as InvoiceReconFileSlot[]).filter(
    (k) => meta.files[k]?.status === "ok"
  ).length;
  return `Invoice recon ${meta.stationCode} (${meta.weekLabel}): ${ok} of 4 files saved.`;
}

export { SLOT_LABELS };