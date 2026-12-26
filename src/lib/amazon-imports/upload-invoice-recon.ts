import { apiClient } from "@/lib/api/client";
import {
  amazonWeekOfSunday,
  isReconSunday,
} from "@/lib/amazon-imports/invoice-recon-dates";
import {
  buildInvoiceReconSummary,
  type InvoiceReconBundleMeta,
  type InvoiceReconFileSlot,
  type InvoiceReconFileStatus,
  SLOT_LABELS,
} from "@/lib/amazon-imports/invoice-recon-types";

const SLOTS: InvoiceReconFileSlot[] = ["wst", "capacity", "revenue", "fantastic"];

type InvoiceReconCapture = {
  summary: string;
};

export function detectInvoiceReconSlot(file: File): InvoiceReconFileSlot | null {
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".zip")) return "wst";
  if (lower.endsWith(".xlsx") || lower.endsWith(".xls")) {
    if (/capacity|reliability|supplementary/i.test(lower)) return "capacity";
    return "capacity";
  }
  if (lower.endsWith(".pdf")) {
    if (/fantastic/i.test(lower)) return "fantastic";
    if (/revenue|invoice/i.test(lower)) return "revenue";
    return null;
  }
  return null;
}

function skippedSlot(label: string): InvoiceReconFileStatus {
  return { status: "not_available", text: `${label} not included in this upload.` };
}

export function buildManualInvoiceReconMeta(input: {
  sunday: string;
  stationCode: string;
  files: Partial<Record<InvoiceReconFileSlot, File>>;
}): InvoiceReconBundleMeta {
  const stationCode = input.stationCode.trim().toUpperCase();
  const week = amazonWeekOfSunday(input.sunday);
  const weekLabel = week?.label ?? input.sunday;

  const files = {} as Record<InvoiceReconFileSlot, InvoiceReconFileStatus>;
  for (const slot of SLOTS) {
    const file = input.files[slot];
    if (!file) {
      files[slot] = skippedSlot(SLOT_LABELS[slot]);
      continue;
    }
    files[slot] = {
      status: "ok",
      name: file.name,
      mime: file.type || guessMime(file),
      text: file.name,
    };
  }

  return {
    sunday: input.sunday,
    stationCode,
    weekLabel,
    files,
  };
}

function guessMime(file: File): string {
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".zip")) return "application/zip";
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".xlsx")) {
    return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  }
  return file.type || "application/octet-stream";
}

export async function uploadInvoiceReconBundle(input: {
  sunday: string;
  stationCode: string;
  files: Partial<Record<InvoiceReconFileSlot, File>>;
}): Promise<{ summary: string; meta: InvoiceReconBundleMeta }> {
  if (!isReconSunday(input.sunday)) {
    throw new Error("Week start must be a Sunday (YYYY-MM-DD).");
  }
  if (!input.stationCode.trim()) {
    throw new Error("Enter the Amazon station code (e.g. WNY2).");
  }

  const meta = buildManualInvoiceReconMeta(input);
  const hasFile = SLOTS.some((slot) => input.files[slot]);
  if (!hasFile) {
    throw new Error("Choose at least one file: WST zip, Capacity xlsx, or invoice PDFs.");
  }

  const form = new FormData();
  form.set("meta", JSON.stringify(meta));
  for (const slot of SLOTS) {
    const file = input.files[slot];
    if (file) form.set(slot, file, file.name);
  }

  const capture = await apiClient<InvoiceReconCapture>("/api/v1/amazon-imports/invoice-recon", {
    method: "POST",
    body: form,
  });

  return {
    summary: capture.summary || buildInvoiceReconSummary(meta),
    meta,
  };
}

/** Assign uploaded files to slots; unknown PDFs fill revenue then fantastic. */
export function mapFilesToReconSlots(files: File[]): Partial<Record<InvoiceReconFileSlot, File>> {
  const out: Partial<Record<InvoiceReconFileSlot, File>> = {};
  const loosePdfs: File[] = [];

  for (const file of files) {
    const slot = detectInvoiceReconSlot(file);
    if (slot === "revenue" || slot === "fantastic") {
      if (!out[slot]) out[slot] = file;
      else loosePdfs.push(file);
      continue;
    }
    if (slot && !out[slot]) {
      out[slot] = file;
      continue;
    }
    if (file.name.toLowerCase().endsWith(".pdf")) loosePdfs.push(file);
  }

  for (const pdf of loosePdfs) {
    if (!out.revenue) out.revenue = pdf;
    else if (!out.fantastic) out.fantastic = pdf;
  }

  return out;
}