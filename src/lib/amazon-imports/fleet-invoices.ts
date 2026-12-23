import { prisma } from "@/lib/prisma";

export type FleetInvoiceSlot = "prepayment" | "reconciliation";

export type FleetInvoiceFileStatus = {
  status: "ok" | "not_available" | "failed";
  text?: string;
  name?: string;
  mime?: string;
  invoiceNumber?: string;
};

export type FleetInvoicesBundleMeta = {
  month: string;
  stationCode: string;
  monthLabel: string;
  files: Record<FleetInvoiceSlot, FleetInvoiceFileStatus>;
  fileCaptureIds?: Record<string, string>;
};

export const FLEET_INVOICE_SLOT_LABELS: Record<FleetInvoiceSlot, string> = {
  prepayment: "Fleet prepayment CSV",
  reconciliation: "Fleet reconciliation CSV",
};

export function parseFleetInvoicesRaw(rawText: string | null): FleetInvoicesBundleMeta | null {
  if (!rawText) return null;
  try {
    const body = JSON.parse(rawText) as FleetInvoicesBundleMeta;
    if (!body?.month || !body.stationCode || !body.files) return null;
    return body;
  } catch {
    return null;
  }
}

export function buildFleetInvoicesSummary(meta: FleetInvoicesBundleMeta): string {
  const ok = (Object.keys(FLEET_INVOICE_SLOT_LABELS) as FleetInvoiceSlot[]).filter(
    (k) => meta.files[k]?.status === "ok"
  ).length;
  return `Fleet invoices ${meta.stationCode} (${meta.monthLabel}): ${ok} of 2 CSVs saved.`;
}

export async function loadLatestFleetInvoices(tenantId: string) {
  const row = await prisma.amazonImportCapture.findFirst({
    where: { tenantId, kind: "fleet_invoices" },
    orderBy: { createdAt: "desc" },
  });
  if (!row?.rawText) return null;
  const meta = parseFleetInvoicesRaw(row.rawText);
  if (!meta) return null;
  return {
    id: row.id,
    importedAt: row.createdAt.toISOString(),
    summary: row.summary,
    ...meta,
  };
}