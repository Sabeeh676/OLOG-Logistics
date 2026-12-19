import { Workbook } from "exceljs";
import { extractText } from "unpdf";

const MAX_BYTES = 8 * 1024 * 1024;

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

async function workbookText(data: Buffer): Promise<string> {
  const workbook = new Workbook();
  await workbook.xlsx.load(data as unknown as Parameters<typeof workbook.xlsx.load>[0]);
  const lines: string[] = [];
  for (const sheet of workbook.worksheets) {
    lines.push(sheet.name);
    sheet.eachRow((row) => {
      const cells: string[] = [];
      row.eachCell({ includeEmpty: false }, (cell) => {
        const text = cellText(cell.value);
        if (text) cells.push(text);
      });
      if (cells.length) lines.push(cells.join(" · "));
    });
  }
  return lines.join("\n").slice(0, 80_000);
}

async function pdfText(data: Buffer): Promise<string> {
  const extracted = await extractText(new Uint8Array(data), { mergePages: true });
  return String(extracted.text || "").replace(/\u00a0/g, " ").trim().slice(0, 80_000);
}

export async function readReportFile(fileName: string, data: Buffer): Promise<string> {
  if (data.length === 0) throw new Error("The report file is empty.");
  if (data.length > MAX_BYTES) throw new Error("The report file is too large.");

  const lower = fileName.toLowerCase();
  if (lower.endsWith(".xlsx")) {
    if (data[0] !== 0x50 || data[1] !== 0x4b) throw new Error("This is not an Excel report.");
    return workbookText(data);
  }
  if (lower.endsWith(".pdf")) {
    if (data.subarray(0, 4).toString() !== "%PDF") throw new Error("This is not a PDF report.");
    return pdfText(data);
  }
  throw new Error("Upload the Amazon report file.");
}
