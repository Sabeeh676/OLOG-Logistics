import { Workbook } from "exceljs";
import type { AmazonImportItem } from "@/lib/amazon-imports/read";

const MAX_BYTES = 8 * 1024 * 1024;
const MAX_ROWS = 2000;

export type DvicWorkbookRead = {
  items: AmazonImportItem[];
};

function cellText(value: unknown): string {
  if (value == null) return "";
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, "0");
    const day = String(value.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return Number.isInteger(value) ? String(value) : String(value);
  }
  if (typeof value === "string") return value.trim();
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    if (typeof record.text === "string") return record.text.trim();
    if ("result" in record) return cellText(record.result);
    if (Array.isArray(record.richText)) {
      return record.richText
        .map((part) =>
          part && typeof part === "object" && "text" in part
            ? String((part as { text: unknown }).text)
            : ""
        )
        .join("")
        .trim();
    }
  }
  return "";
}

function headerKey(value: string): string {
  return value.trim().toLowerCase().replace(/[\s-]+/g, "_");
}

function inspectionLabel(value: string): string {
  const key = value.toLowerCase();
  if (key.includes("pre")) return "Pre-trip";
  if (key.includes("post")) return "Post-trip";
  return value.trim() || "DVIC";
}

function dateOnly(value: unknown): string {
  if (typeof value === "number" && value > 20_000 && value < 80_000) {
    const utc = new Date(Date.UTC(1899, 11, 30) + Math.floor(value) * 86_400_000);
    const year = utc.getUTCFullYear();
    const month = String(utc.getUTCMonth() + 1).padStart(2, "0");
    const day = String(utc.getUTCDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }
  const text = cellText(value);
  const iso = text.match(/^(\d{4}-\d{2}-\d{2})/);
  return iso?.[1] ?? text;
}

export async function readDvicWorkbook(data: Buffer): Promise<DvicWorkbookRead> {
  if (data.length === 0) throw new Error("The DVIC file is empty.");
  if (data.length > MAX_BYTES) throw new Error("The DVIC file is too large.");
  if (data[0] !== 0x50 || data[1] !== 0x4b) {
    throw new Error("Upload the DVIC Excel file (.xlsx).");
  }

  const workbook = new Workbook();
  try {
    await workbook.xlsx.load(data as unknown as Parameters<typeof workbook.xlsx.load>[0]);
  } catch {
    throw new Error("This file is not a DVIC spreadsheet.");
  }

  const sheet = workbook.getWorksheet("DVIC Detail") ?? workbook.worksheets[0];
  if (!sheet) throw new Error("The DVIC spreadsheet has no sheet.");

  let headerRowNumber = 0;
  const columns = new Map<string, number>();
  const scanUntil = Math.min(sheet.rowCount || 0, 15);

  for (let rowNumber = 1; rowNumber <= scanUntil; rowNumber += 1) {
    columns.clear();
    const row = sheet.getRow(rowNumber);
    row.eachCell({ includeEmpty: false }, (cell, colNumber) => {
      const key = headerKey(cellText(cell.value));
      if (key) columns.set(key, colNumber);
    });
    if (columns.has("duration")) {
      headerRowNumber = rowNumber;
      break;
    }
  }

  const durationCol = columns.get("duration");
  if (!headerRowNumber || !durationCol) {
    throw new Error("This spreadsheet does not look like a DVIC report.");
  }

  const driverCol =
    columns.get("transporter_name") ?? columns.get("driver_name") ?? columns.get("driver");
  const dateCol = columns.get("start_date") ?? columns.get("date");
  const fleetCol = columns.get("fleet_type");
  const typeCol = columns.get("inspection_type") ?? columns.get("type");
  const vanCol =
    columns.get("vin") ??
    columns.get("vehicle_id") ??
    columns.get("vehicle_name") ??
    columns.get("van") ??
    columns.get("van_name") ??
    columns.get("asset_id") ??
    columns.get("dsp_vehicle_id") ??
    columns.get("vehicle");
  const lastRow = Math.min(sheet.rowCount || 0, headerRowNumber + MAX_ROWS);
  const items: AmazonImportItem[] = [];

  for (let rowNumber = headerRowNumber + 1; rowNumber <= lastRow; rowNumber += 1) {
    const row = sheet.getRow(rowNumber);
    const seconds = Number(cellText(row.getCell(durationCol).value));
    if (!Number.isFinite(seconds) || seconds < 0) continue;

    const typeRaw = typeCol ? cellText(row.getCell(typeCol).value) : "";
    const driver = driverCol ? cellText(row.getCell(driverCol).value) : "";
    const date = dateCol ? dateOnly(row.getCell(dateCol).value) : "";
    const fleetType = fleetCol ? cellText(row.getCell(fleetCol).value) : "";
    const van = vanCol ? cellText(row.getCell(vanCol).value) : "";

    items.push({
      label: inspectionLabel(typeRaw),
      detail: `${Math.round(seconds)} sec`,
      driver: driver || null,
      date: date || null,
      fleetType: fleetType || null,
      seconds: Math.round(seconds),
      van: van || null,
    });
  }

  if (items.length === 0) {
    throw new Error("No inspection times were found in this file.");
  }

  return { items };
}
