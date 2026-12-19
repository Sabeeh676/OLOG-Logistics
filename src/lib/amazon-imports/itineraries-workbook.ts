import { Workbook } from "exceljs";
import type { AmazonImportItem } from "@/lib/amazon-imports/read";
import { dateFromRoutesFileName } from "@/lib/amazon-imports/routes-workbook";

const MAX_BYTES = 8 * 1024 * 1024;

export type ItineraryRow = {
  driver: string;
  route: string;
  stops: number | null;
  packages: number | null;
  progress: string | null;
  serviceType: string | null;
  lastStop: string | null;
  returnTime: string | null;
  stopsPerHour: number | null;
  van: string | null;
  vanType: string | null;
};

export type ItinerariesFile = {
  date: string | null;
  rows: ItineraryRow[];
};

function cellText(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return String(value).trim();
  }
  if (value instanceof Date) {
    return value.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  }
  if (typeof value === "object" && "text" in value && typeof value.text === "string") {
    return value.text.trim();
  }
  if (typeof value === "object" && "result" in value) {
    return cellText(value.result);
  }
  return "";
}

function headerKey(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

function wholeNumber(value: string): number | null {
  if (!value) return null;
  const parsed = Number(value.replace(/,/g, ""));
  return Number.isFinite(parsed) ? Math.round(parsed) : null;
}

function decimalNumber(value: string): number | null {
  if (!value) return null;
  const parsed = Number(value.replace(/,/g, ""));
  return Number.isFinite(parsed) ? parsed : null;
}

function firstValue(values: Record<string, string>, keys: string[]): string {
  for (const key of keys) {
    if (values[key]) return values[key];
  }
  return "";
}

function rowFromValues(values: Record<string, string>): ItineraryRow | null {
  const driver = firstValue(values, ["drivername", "deliveryassociatename", "driver", "daname"]);
  const route = firstValue(values, ["routecode", "route"]);
  if (!driver || !route) return null;
  return {
    driver,
    route,
    stops: wholeNumber(firstValue(values, ["allstops", "stops", "totalstops"])),
    packages: wholeNumber(firstValue(values, ["totalpackages", "totaldeliveries", "packages"])),
    progress: firstValue(values, ["routeprogress", "progress", "status"]) || null,
    serviceType: firstValue(values, ["deliveryservicetype", "servicetype"]) || null,
    lastStop:
      firstValue(values, [
        "laststop",
        "laststoptime",
        "laststopcompleted",
        "laststopcompletiontime",
        "lastcompletedstop",
        "lastcompletedstoptime",
        "actuallaststop",
        "lastdelivery",
        "lastdeliverytime",
      ]) || null,
    returnTime: firstValue(values, ["returntime", "plannedreturn", "returntostation"]) || null,
    stopsPerHour: decimalNumber(firstValue(values, ["stopsperhour", "stopshr", "stopsperhr", "sph"])),
    van: firstValue(values, ["van", "vannumber", "vehiclename", "vehicle"]) || null,
    vanType: firstValue(values, ["vantype", "vehicletype"]) || null,
  };
}

export function itemsFromItineraries(rows: ItineraryRow[]): AmazonImportItem[] {
  return rows.map((row) => ({
    label: row.driver,
    detail: row.route,
    driver: row.driver,
    seconds: row.stops,
    date: row.lastStop,
    fleetType: row.vanType || row.serviceType,
    status: row.progress,
    van: row.van,
  }));
}

function sheetRows(headers: string[], readRow: (index: number) => Record<string, string>, rowCount: number): ItineraryRow[] {
  if (!headers.includes("routecode") && !headers.includes("route")) return [];
  if (!headers.includes("drivername") && !headers.includes("driver") && !headers.includes("deliveryassociatename")) {
    return [];
  }
  const found: ItineraryRow[] = [];
  const seen = new Set<string>();
  for (let index = 0; index < rowCount; index += 1) {
    const item = rowFromValues(readRow(index));
    if (!item) continue;
    const key = `${item.route}|${item.driver}`;
    if (seen.has(key)) continue;
    seen.add(key);
    found.push(item);
  }
  return found;
}

async function rowsFromWorkbook(data: Buffer): Promise<ItineraryRow[]> {
  const workbook = new Workbook();
  await workbook.xlsx.load(data as unknown as Parameters<typeof workbook.xlsx.load>[0]);
  const found: ItineraryRow[] = [];

  for (const sheet of workbook.worksheets) {
    let headerRowNumber = 0;
    let headers: string[] = [];
    const lastHeaderScan = Math.min(sheet.rowCount || 0, 8);
    for (let rowNumber = 1; rowNumber <= lastHeaderScan; rowNumber += 1) {
      const next: string[] = [];
      sheet.getRow(rowNumber).eachCell({ includeEmpty: true }, (cell, index) => {
        next[index] = headerKey(cellText(cell.value));
      });
      if (next.includes("routecode") || next.includes("drivername")) {
        headerRowNumber = rowNumber;
        headers = next;
        break;
      }
    }
    if (!headerRowNumber) continue;

    const rows: Record<string, string>[] = [];
    sheet.eachRow((row, rowNumber) => {
      if (rowNumber <= headerRowNumber) return;
      const values: Record<string, string> = {};
      row.eachCell({ includeEmpty: true }, (cell, index) => {
        const key = headers[index];
        if (!key || key === "transporterid") return;
        values[key] = cellText(cell.value);
      });
      rows.push(values);
    });
    found.push(
      ...sheetRows(
        headers,
        (index) => rows[index] ?? {},
        rows.length
      )
    );
  }

  return found;
}

function rowsFromCsv(text: string): ItineraryRow[] {
  const lines = text.split(/\r?\n/).filter((line) => line.trim());
  if (lines.length === 0) return [];
  const headers = lines[0].split(",").map((part) => headerKey(part.replace(/^"|"$/g, "")));
  const rows = lines.slice(1).map((line) => {
    const cells = line.split(",").map((part) => part.replace(/^"|"$/g, "").trim());
    const values: Record<string, string> = {};
    headers.forEach((key, index) => {
      if (!key || key === "transporterid") return;
      values[key] = cells[index] || "";
    });
    return values;
  });
  return sheetRows(headers, (index) => rows[index] ?? {}, rows.length);
}

export async function readItinerariesFile(fileName: string, data: Buffer): Promise<ItinerariesFile> {
  if (data.length === 0) throw new Error("The itineraries file is empty.");
  if (data.length > MAX_BYTES) throw new Error("The itineraries file is too large.");

  const lower = fileName.toLowerCase();
  let rows: ItineraryRow[] = [];
  if (lower.endsWith(".csv")) {
    rows = rowsFromCsv(data.toString("utf8"));
  } else {
    if (data[0] !== 0x50 || data[1] !== 0x4b) throw new Error("This is not the Amazon itineraries file.");
    rows = await rowsFromWorkbook(data);
  }

  if (rows.length === 0) throw new Error("No itineraries were found in the Amazon file.");
  return {
    date: dateFromRoutesFileName(fileName),
    rows: rows.slice(0, 400),
  };
}

export function readItinerariesPayload(rawText: string | null | undefined): ItinerariesFile | null {
  if (!rawText) return null;
  try {
    const parsed = JSON.parse(rawText) as { date?: unknown; rows?: unknown };
    if (!Array.isArray(parsed.rows)) return null;
    const rows = parsed.rows.flatMap((item) => {
      if (!item || typeof item !== "object") return [];
      const row = item as Record<string, unknown>;
      if (typeof row.driver !== "string" || typeof row.route !== "string") return [];
      return [
        {
          driver: row.driver,
          route: row.route,
          stops: typeof row.stops === "number" ? row.stops : null,
          packages: typeof row.packages === "number" ? row.packages : null,
          progress: typeof row.progress === "string" ? row.progress : null,
          serviceType: typeof row.serviceType === "string" ? row.serviceType : null,
          lastStop: typeof row.lastStop === "string" ? row.lastStop : null,
          returnTime: typeof row.returnTime === "string" ? row.returnTime : null,
          stopsPerHour: typeof row.stopsPerHour === "number" ? row.stopsPerHour : null,
          van: typeof row.van === "string" ? row.van : null,
          vanType: typeof row.vanType === "string" ? row.vanType : null,
        } satisfies ItineraryRow,
      ];
    });
    if (rows.length === 0) return null;
    return {
      date: typeof parsed.date === "string" ? parsed.date : null,
      rows,
    };
  } catch {
    return null;
  }
}
