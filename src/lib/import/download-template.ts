/** Client-side download helpers for bulk-import Excel/CSV templates. */

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function rowsToCsv(rows: string[][]): string {
  return rows.map((row) => row.map(escapeCsvCell).join(",")).join("\r\n");
}

/**
 * UTF-8 BOM so Excel opens columns correctly on Windows.
 * File is .csv (matches Import CSV) and opens natively in Excel.
 */
export function downloadExcelCsvTemplate(input: {
  filename: string;
  headers: string[];
  sampleRows?: string[][];
}): void {
  const rows = [input.headers, ...(input.sampleRows ?? [])];
  const csv = `\uFEFF${rowsToCsv(rows)}`;
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = input.filename.endsWith(".csv")
    ? input.filename
    : `${input.filename}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export const EMPLOYEE_IMPORT_HEADERS = [
  "Name",
  "Email",
  "Role",
  "License",
  "Expiration",
] as const;

export const EMPLOYEE_IMPORT_SAMPLE_ROWS: string[][] = [
  ["Jane Doe", "jane.doe@example.com", "Employee", "D1234567", "2027-06-15"],
  ["Sam Rivera", "sam.rivera@example.com", "Supervisor", "", ""],
];

export function downloadEmployeeImportTemplate(): void {
  downloadExcelCsvTemplate({
    filename: "olog-employees-bulk-import-template.csv",
    headers: [...EMPLOYEE_IMPORT_HEADERS],
    sampleRows: EMPLOYEE_IMPORT_SAMPLE_ROWS,
  });
}

export const VEHICLE_IMPORT_HEADERS = [
  "Make",
  "Model",
  "Year",
  "License Plate",
  "Insurance Expiration",
  "VIN",
  "Status",
  "Unit Number",
] as const;

export const VEHICLE_IMPORT_SAMPLE_ROWS: string[][] = [
  [
    "Freightliner",
    "Cascadia",
    "2022",
    "ABC1234",
    "2026-12-31",
    "1FUJGLDR5CSBA1234",
    "Active",
    "OLOG1",
  ],
  ["Ford", "Transit", "2021", "XYZ9876", "2026-08-01", "", "Active", "OLOG2"],
];

export function downloadVehicleImportTemplate(): void {
  downloadExcelCsvTemplate({
    filename: "olog-fleet-bulk-import-template.csv",
    headers: [...VEHICLE_IMPORT_HEADERS],
    sampleRows: VEHICLE_IMPORT_SAMPLE_ROWS,
  });
}
