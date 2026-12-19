import { Workbook } from "exceljs";
import type { AmazonImportItem } from "@/lib/amazon-imports/read";

const MAX_BYTES = 8 * 1024 * 1024;
const VIN = /\b[A-HJ-NPR-Z0-9]{17}\b/i;

function cellText(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return String(value).trim();
  }
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "object" && "text" in value && typeof value.text === "string") {
    return value.text.trim();
  }
  if (typeof value === "object" && "result" in value) {
    return cellText(value.result);
  }
  return "";
}

function vinsFromText(text: string): string[] {
  return Array.from(new Set((text.match(new RegExp(VIN, "gi")) ?? []).map((vin) => vin.toUpperCase())));
}

function headerKey(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

function vanTypeLabel(serviceTier: string, serviceType: string): string | null {
  const tier = serviceTier.toUpperCase();
  if (tier.includes("EXTRA_LARGE") || /extra large/i.test(serviceType)) return "X-Large";
  if (tier.includes("LARGE") || /large van/i.test(serviceType)) return "Large";
  return serviceType || serviceTier || null;
}

function ownershipLabel(value: string): string | null {
  const key = value.trim().toUpperCase();
  if (!key) return null;
  if (key === "AMAZON_RENTAL") return "Amazon rental";
  if (key === "RENTAL") return "Rental";
  return value.trim();
}

function statusLabel(operational: string, status: string): string | null {
  const op = operational.trim().toUpperCase();
  if (op === "GROUNDED") return "Grounded";
  if (op === "OPERATIONAL") return "Active";
  if (op) return operational.trim();
  return status.trim() || null;
}

function dateText(value: unknown): string | null {
  const text = cellText(value);
  if (!text) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10);
  const parsed = new Date(text);
  if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10);
  return text;
}

function itemFromRow(row: Record<string, string>): AmazonImportItem | null {
  const vin = (row.vin || "").toUpperCase();
  if (!VIN.test(vin)) return null;
  return {
    label: vin,
    detail: "VIN",
    van: row.vehiclename || null,
    plate: row.licenseplatenumber || null,
    make: row.make || null,
    model: row.model || null,
    year: row.year || null,
    fleetType: vanTypeLabel(row.servicetier || "", row.servicetype || ""),
    status: statusLabel(row.operationalstatus || "", row.status || ""),
    ownership: ownershipLabel(row.ownershiptype || ""),
    registration: row.registrationexpirydate || null,
    date: row.registrationexpirydate || null,
  };
}

async function rowsFromWorkbook(data: Buffer): Promise<AmazonImportItem[]> {
  const workbook = new Workbook();
  await workbook.xlsx.load(data as unknown as Parameters<typeof workbook.xlsx.load>[0]);
  const found: AmazonImportItem[] = [];
  const seen = new Set<string>();

  for (const sheet of workbook.worksheets) {
    const headerRow = sheet.getRow(1);
    const headers: string[] = [];
    headerRow.eachCell({ includeEmpty: true }, (cell, index) => {
      headers[index] = headerKey(cellText(cell.value));
    });
    const hasRoster = headers.includes("vin") && headers.includes("vehiclename");

    sheet.eachRow((row, rowNumber) => {
      if (hasRoster && rowNumber === 1) return;
      if (hasRoster) {
        const values: Record<string, string> = {};
        row.eachCell({ includeEmpty: true }, (cell, index) => {
          const key = headers[index];
          if (!key) return;
          values[key] = key === "registrationexpirydate" ? dateText(cell.value) || "" : cellText(cell.value);
        });
        const item = itemFromRow(values);
        if (item && !seen.has(item.label)) {
          seen.add(item.label);
          found.push(item);
        }
        return;
      }
      row.eachCell({ includeEmpty: false }, (cell) => {
        for (const vin of vinsFromText(cellText(cell.value))) {
          if (seen.has(vin)) continue;
          seen.add(vin);
          found.push({ label: vin, detail: "VIN" });
        }
      });
    });
  }
  return found;
}

function rowsFromCsv(text: string): AmazonImportItem[] {
  const lines = text.split(/\r?\n/).filter((line) => line.trim());
  if (lines.length === 0) return [];
  const headers = lines[0].split(",").map((part) => headerKey(part.replace(/^"|"$/g, "")));
  if (!headers.includes("vin") || !headers.includes("vehiclename")) {
    return vinsFromText(text).map((vin) => ({ label: vin, detail: "VIN" }));
  }
  const found: AmazonImportItem[] = [];
  const seen = new Set<string>();
  for (const line of lines.slice(1)) {
    const cells = line.split(",").map((part) => part.replace(/^"|"$/g, "").trim());
    const values: Record<string, string> = {};
    headers.forEach((key, index) => {
      values[key] = cells[index] || "";
    });
    const item = itemFromRow(values);
    if (item && !seen.has(item.label)) {
      seen.add(item.label);
      found.push(item);
    }
  }
  return found;
}

export async function readFleetRosterFile(fileName: string, data: Buffer): Promise<AmazonImportItem[]> {
  if (data.length === 0) throw new Error("The van roster file is empty.");
  if (data.length > MAX_BYTES) throw new Error("The van roster file is too large.");

  const lower = fileName.toLowerCase();
  let items: AmazonImportItem[] = [];
  if (lower.endsWith(".csv")) {
    items = rowsFromCsv(data.toString("utf8"));
  } else {
    if (data[0] !== 0x50 || data[1] !== 0x4b) throw new Error("This is not the Amazon van roster.");
    items = await rowsFromWorkbook(data);
  }

  if (items.length === 0) throw new Error("No vans were found in the Amazon roster file.");
  return items.slice(0, 400);
}
