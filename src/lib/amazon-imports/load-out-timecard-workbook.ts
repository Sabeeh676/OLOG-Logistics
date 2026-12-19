import { Workbook } from "exceljs";

const MAX_BYTES = 4 * 1024 * 1024;

export type LoadOutTimecardRow = {
  driver: string;
  timeIn: string | null;
  timeOut: string | null;
};

export type LoadOutTimecardFile = {
  rows: LoadOutTimecardRow[];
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
    return cellText((value as { result: unknown }).result);
  }
  return "";
}

function headerKey(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

function pickColumn(headers: string[], keys: string[]): number {
  return headers.findIndex((header) => keys.includes(headerKey(header)));
}

function parseSheetRows(sheet: { eachRow: (fn: (row: { eachCell: (fn: (cell: { value: unknown }) => void) => void }) => void) => void }): LoadOutTimecardRow[] {
  const lines: string[][] = [];
  sheet.eachRow((row) => {
    const cells: string[] = [];
    row.eachCell((cell) => cells.push(cellText(cell.value)));
    if (cells.some((cell) => cell)) lines.push(cells);
  });
  if (lines.length === 0) return [];

  const headerIndex = lines.findIndex((cells) => {
    const keys = cells.map(headerKey);
    return keys.some((key) => /driver|associate|name/.test(key));
  });
  const headers = (lines[headerIndex >= 0 ? headerIndex : 0] ?? []).map(headerKey);
  const dataStart = headerIndex >= 0 ? headerIndex + 1 : 0;

  const driverCol = pickColumn(headers, ["drivername", "driver", "name", "deliveryassociatename"]);
  const inCol = pickColumn(headers, ["timein", "clockin", "punchin", "in"]);
  const outCol = pickColumn(headers, ["timeout", "clockout", "punchout", "out"]);

  const rows: LoadOutTimecardRow[] = [];
  for (const cells of lines.slice(dataStart)) {
    const driver = driverCol >= 0 ? cells[driverCol]?.trim() : cells[0]?.trim();
    if (!driver) continue;
    rows.push({
      driver,
      timeIn: inCol >= 0 ? cells[inCol]?.trim() || null : null,
      timeOut: outCol >= 0 ? cells[outCol]?.trim() || null : null,
    });
    if (rows.length >= 300) break;
  }
  return rows;
}

function parseCsv(text: string): LoadOutTimecardRow[] {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (lines.length === 0) return [];
  const delimiter = lines[0].includes("\t") ? "\t" : ",";
  const grid = lines.map((line) => line.split(delimiter).map((cell) => cell.trim().replace(/^"|"$/g, "")));
  const headers = grid[0].map(headerKey);
  const driverCol = pickColumn(headers, ["drivername", "driver", "name", "deliveryassociatename"]);
  const inCol = pickColumn(headers, ["timein", "clockin", "punchin", "in"]);
  const outCol = pickColumn(headers, ["timeout", "clockout", "punchout", "out"]);
  const rows: LoadOutTimecardRow[] = [];
  for (const cells of grid.slice(1)) {
    const driver = driverCol >= 0 ? cells[driverCol]?.trim() : cells[0]?.trim();
    if (!driver) continue;
    rows.push({
      driver,
      timeIn: inCol >= 0 ? cells[inCol]?.trim() || null : null,
      timeOut: outCol >= 0 ? cells[outCol]?.trim() || null : null,
    });
  }
  return rows;
}

export async function parseLoadOutTimecardFile(buffer: Buffer, fileName: string): Promise<LoadOutTimecardFile> {
  if (buffer.length > MAX_BYTES) {
    throw new Error("That timecard file is too large.");
  }
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".csv")) {
    return { rows: parseCsv(buffer.toString("utf8")) };
  }

  const workbook = new Workbook();
  await workbook.xlsx.load(buffer as unknown as Parameters<typeof workbook.xlsx.load>[0]);
  const sheet = workbook.worksheets[0];
  if (!sheet) return { rows: [] };
  return { rows: parseSheetRows(sheet) };
}

export function readLoadOutTimecardPayload(rawText: string | null | undefined): LoadOutTimecardFile | null {
  if (!rawText) return null;
  try {
    const parsed = JSON.parse(rawText) as LoadOutTimecardFile;
    if (!parsed || !Array.isArray(parsed.rows)) return null;
    return parsed;
  } catch {
    return null;
  }
}