import {
  buildInvoiceReconSummary,
  type InvoiceReconBundleMeta,
  type InvoiceReconFileSlot,
  type InvoiceReconSummary,
  parseInvoiceReconRaw,
  SLOT_LABELS,
} from "@/lib/amazon-imports/invoice-recon-types";
import { prisma } from "@/lib/prisma";

export type {
  InvoiceReconBundleMeta,
  InvoiceReconFileSlot,
  InvoiceReconFileStatus,
  InvoiceReconSummary,
} from "@/lib/amazon-imports/invoice-recon-types";
export { SLOT_LABELS, parseInvoiceReconRaw, buildInvoiceReconSummary };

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