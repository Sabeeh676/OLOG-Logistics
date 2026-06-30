"use client";

import Papa from "papaparse";

export type ParsedCsvRow = Record<string, string>;

export function parseEmployeeCsvFile(
  file: File
): Promise<{ rows: ParsedCsvRow[]; fileName: string }> {
  return new Promise((resolve, reject) => {
    Papa.parse<ParsedCsvRow>(file, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (header) => header.trim(),
      complete: (results) => {
        if (results.errors.length > 0) {
          reject(new Error(results.errors[0]?.message ?? "Failed to parse CSV file."));
          return;
        }

        const rows = results.data.filter((row) =>
          Object.values(row).some((value) => String(value ?? "").trim() !== "")
        );

        if (rows.length === 0) {
          reject(new Error("CSV file contains no employee rows."));
          return;
        }

        resolve({ rows, fileName: file.name });
      },
      error: (error) => {
        reject(new Error(error.message));
      },
    });
  });
}
