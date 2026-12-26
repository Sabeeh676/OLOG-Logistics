"use client";

import type { ParsedCsvRow } from "@/lib/employees/parse-csv-client";
import { parseEmployeeCsvFile } from "@/lib/employees/parse-csv-client";

export async function parseEmployeeImportFile(
  file: File
): Promise<{ rows: ParsedCsvRow[]; fileName: string }> {
  const lower = file.name.toLowerCase();
  if (!lower.endsWith(".xlsx") && !lower.endsWith(".csv")) {
    throw new Error("Upload a .csv or .xlsx file (Amazon roster export or OLOG template).");
  }

  if (lower.endsWith(".csv")) {
    return parseEmployeeCsvFile(file);
  }

  const { Workbook } = await import("exceljs");
  const buffer = await file.arrayBuffer();
  const workbook = new Workbook();
  await workbook.xlsx.load(
    buffer as unknown as Parameters<typeof workbook.xlsx.load>[0]
  );
  const sheet = workbook.worksheets[0];
  if (!sheet) {
    throw new Error("The Excel file has no worksheet.");
  }

  const headers: string[] = [];
  sheet.getRow(1).eachCell({ includeEmpty: true }, (cell, colNumber) => {
    headers[colNumber - 1] = String(cell.value ?? "").trim();
  });

  const rows: ParsedCsvRow[] = [];
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const record: ParsedCsvRow = {};
    let hasValue = false;
    headers.forEach((header, index) => {
      if (!header) return;
      const cell = row.getCell(index + 1);
      const text = (cell.text ?? String(cell.value ?? "")).trim();
      if (text) hasValue = true;
      record[header] = text;
    });
    if (hasValue) rows.push(record);
  });

  if (rows.length === 0) {
    throw new Error("The Excel file contains no employee rows.");
  }

  return { rows, fileName: file.name };
}