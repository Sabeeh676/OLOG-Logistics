import { Workbook } from "exceljs";
import type { AmazonImportItem } from "@/lib/amazon-imports/read";

const MAX_BYTES = 8 * 1024 * 1024;

export type TodayRouteRow = {
  driver: string;
  route: string;
  stops: number | null;
  packages: number | null;
  plannedDeparture: string | null;
  durationMinutes: number | null;
  serviceType: string | null;
  progress: string | null;
  stopsComplete: number | null;
};

export type TodayRoutesFile = {
  date: string | null;
  rows: TodayRouteRow[];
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

export function dateFromRoutesFileName(fileName: string): string | null {
  const match = fileName.match(/(20\d{2}-\d{2}-\d{2})/);
  return match ? match[1] : null;
}

function rowFromValues(values: Record<string, string>): TodayRouteRow | null {
  const driver = values.drivername || values.deliveryassociatename || values.driver || "";
  const route = values.routecode || values.route || "";
  if (!driver || !route) return null;
  return {
    driver,
    route,
    stops: wholeNumber(values.allstops || values.stops || ""),
    packages: wholeNumber(values.totaldeliveries || values.packages || values.totalpickups || ""),
    plannedDeparture: values.planneddeparturetime || values.planneddeparture || null,
    durationMinutes: wholeNumber(values.routeduration || values.duration || ""),
    serviceType: values.deliveryservicetype || values.servicetype || null,
    progress: values.routeprogress || values.progress || null,
    stopsComplete: wholeNumber(values.stopscomplete || ""),
  };
}

export function itemsFromTodayRoutes(rows: TodayRouteRow[]): AmazonImportItem[] {
  return rows.map((row) => ({
    label: row.driver,
    detail: row.route,
    driver: row.driver,
    seconds: row.stops,
    date: row.plannedDeparture,
    fleetType: row.serviceType,
    status: row.progress,
  }));
}

async function rowsFromWorkbook(data: Buffer): Promise<TodayRouteRow[]> {
  const workbook = new Workbook();
  await workbook.xlsx.load(data as unknown as Parameters<typeof workbook.xlsx.load>[0]);
  const found: TodayRouteRow[] = [];
  const seen = new Set<string>();

  for (const sheet of workbook.worksheets) {
    const headerRow = sheet.getRow(1);
    const headers: string[] = [];
    headerRow.eachCell({ includeEmpty: true }, (cell, index) => {
      headers[index] = headerKey(cellText(cell.value));
    });
    if (!headers.includes("routecode") || !headers.includes("drivername")) continue;

    sheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return;
      const values: Record<string, string> = {};
      row.eachCell({ includeEmpty: true }, (cell, index) => {
        const key = headers[index];
        if (!key || key === "transporterid") return;
        values[key] = cellText(cell.value);
      });
      const item = rowFromValues(values);
      if (!item) return;
      const key = `${item.route}|${item.driver}`;
      if (seen.has(key)) return;
      seen.add(key);
      found.push(item);
    });
  }

  return found;
}

function rowsFromCsv(text: string): TodayRouteRow[] {
  const lines = text.split(/\r?\n/).filter((line) => line.trim());
  if (lines.length === 0) return [];
  const headers = lines[0].split(",").map((part) => headerKey(part.replace(/^"|"$/g, "")));
  if (!headers.includes("routecode") || !headers.includes("drivername")) return [];

  const found: TodayRouteRow[] = [];
  const seen = new Set<string>();
  for (const line of lines.slice(1)) {
    const cells = line.split(",").map((part) => part.replace(/^"|"$/g, "").trim());
    const values: Record<string, string> = {};
    headers.forEach((key, index) => {
      if (!key || key === "transporterid") return;
      values[key] = cells[index] || "";
    });
    const item = rowFromValues(values);
    if (!item) continue;
    const key = `${item.route}|${item.driver}`;
    if (seen.has(key)) continue;
    seen.add(key);
    found.push(item);
  }
  return found;
}

export async function readTodayRoutesFile(fileName: string, data: Buffer): Promise<TodayRoutesFile> {
  if (data.length === 0) throw new Error("The routes file is empty.");
  if (data.length > MAX_BYTES) throw new Error("The routes file is too large.");

  const lower = fileName.toLowerCase();
  let rows: TodayRouteRow[] = [];
  if (lower.endsWith(".csv")) {
    rows = rowsFromCsv(data.toString("utf8"));
  } else {
    if (data[0] !== 0x50 || data[1] !== 0x4b) throw new Error("This is not the Amazon routes file.");
    rows = await rowsFromWorkbook(data);
  }

  if (rows.length === 0) throw new Error("No routes were found in the Amazon routes file.");
  return {
    date: dateFromRoutesFileName(fileName),
    rows: rows.slice(0, 400),
  };
}

export function readTodayRoutesPayload(rawText: string | null | undefined): TodayRoutesFile | null {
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
          plannedDeparture: typeof row.plannedDeparture === "string" ? row.plannedDeparture : null,
          durationMinutes: typeof row.durationMinutes === "number" ? row.durationMinutes : null,
          serviceType: typeof row.serviceType === "string" ? row.serviceType : null,
          progress: typeof row.progress === "string" ? row.progress : null,
          stopsComplete: typeof row.stopsComplete === "number" ? row.stopsComplete : null,
        } satisfies TodayRouteRow,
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
