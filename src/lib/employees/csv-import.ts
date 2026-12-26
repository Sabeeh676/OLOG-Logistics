import type { UserRole } from "@/lib/auth/types";
import { ROLE_LABELS } from "@/lib/auth/types";
import { splitFullName } from "@/lib/employees/types";

export type CsvEmployeeRow = {
  rowNumber: number;
  name: string;
  email: string;
  role: string;
  license: string;
  expiration: string;
};

export type PreparedEmployeeImport = {
  rowNumber: number;
  firstName: string;
  lastName: string;
  email: string;
  role: Exclude<UserRole, "SYSTEM_ADMIN">;
  driverLicense?: string;
  licenseExpiration?: string;
};

export type CsvImportRowError = {
  rowNumber: number;
  message: string;
  raw?: Partial<CsvEmployeeRow>;
};

export type CsvImportParseResult = {
  headers: string[];
  rows: CsvEmployeeRow[];
  prepared: PreparedEmployeeImport[];
  errors: CsvImportRowError[];
};

const HEADER_ALIASES: Record<string, keyof Omit<CsvEmployeeRow, "rowNumber">> = {
  name: "name",
  "full name": "name",
  employee: "name",
  email: "email",
  "email address": "email",
  role: "role",
  license: "license",
  "driver license": "license",
  "drivers license": "license",
  "driver's license": "license",
  "license number": "license",
  expiration: "expiration",
  "license expiration": "expiration",
  expiry: "expiration",
  "expiration date": "expiration",
  "name and transporter id": "name",
  "associate name": "name",
  position: "role",
  "job title": "role",
  "id expiration": "expiration",
  "transporter id": "license",
};

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === "," && !inQuotes) {
      result.push(stripQuotes(current.trim()));
      current = "";
    } else {
      current += char;
    }
  }

  result.push(stripQuotes(current.trim()));
  return result;
}

function stripQuotes(value: string): string {
  return value.replace(/^"([\s\S]*)"$/ , "$1").trim();
}

function normalizeHeader(header: string): string {
  return header.trim().toLowerCase().replace(/\s+/g, " ");
}

function mapRole(value: string): Exclude<UserRole, "SYSTEM_ADMIN"> | null {
  const normalized = value.trim().toLowerCase();

  const direct: Record<string, Exclude<UserRole, "SYSTEM_ADMIN">> = {
    employee: "EMPLOYEE",
    driver: "EMPLOYEE",
    "employee / driver": "EMPLOYEE",
    helper: "EMPLOYEE",
    "helper, driver": "EMPLOYEE",
    supervisor: "SUPERVISOR",
    "company admin": "COMPANY_ADMIN",
    "company administrator": "COMPANY_ADMIN",
    admin: "COMPANY_ADMIN",
    company_admin: "COMPANY_ADMIN",
    supervisor_role: "SUPERVISOR",
  };

  if (direct[normalized]) return direct[normalized];
  if (/driver|helper|associate|da\b/i.test(normalized)) return "EMPLOYEE";

  if (normalized === "company_admin" || normalized === "supervisor" || normalized === "employee") {
    return normalized.toUpperCase() as Exclude<UserRole, "SYSTEM_ADMIN">;
  }

  const labelMatch = (
    Object.entries(ROLE_LABELS) as [UserRole, string][]
  ).find(([, label]) => label.toLowerCase() === normalized);

  if (labelMatch && labelMatch[0] !== "SYSTEM_ADMIN") {
    return labelMatch[0] as Exclude<UserRole, "SYSTEM_ADMIN">;
  }

  return null;
}

function normalizeExpiration(value: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;

  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }

  const slashMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (slashMatch) {
    const [, month, day, year] = slashMatch;
    return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  }

  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }

  return undefined;
}

export function parseEmployeeCsv(content: string): CsvImportParseResult {
  const lines = content
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return { headers: [], rows: [], prepared: [], errors: [{ rowNumber: 0, message: "CSV file is empty" }] };
  }

  const headerCells = parseCsvLine(lines[0]);
  const headers = headerCells.map(normalizeHeader);

  const columnIndex: Partial<Record<keyof Omit<CsvEmployeeRow, "rowNumber">, number>> = {};
  headers.forEach((header, index) => {
    const key = HEADER_ALIASES[header];
    if (key) columnIndex[key] = index;
  });

  const requiredColumns: (keyof Omit<CsvEmployeeRow, "rowNumber">)[] = [
    "name",
    "email",
    "role",
  ];

  const missing = requiredColumns.filter((col) => columnIndex[col] === undefined);
  if (missing.length > 0) {
    return {
      headers: headerCells,
      rows: [],
      prepared: [],
      errors: [
        {
          rowNumber: 0,
          message: `Missing required column(s): ${missing.join(", ")}. Expected headers like Name, Email, Role, License, Expiration.`,
        },
      ],
    };
  }

  const rows: CsvEmployeeRow[] = [];
  const prepared: PreparedEmployeeImport[] = [];
  const errors: CsvImportRowError[] = [];

  for (let i = 1; i < lines.length; i++) {
    const rowNumber = i + 1;
    const cells = parseCsvLine(lines[i]);

    const row: CsvEmployeeRow = {
      rowNumber,
      name: cells[columnIndex.name!] ?? "",
      email: cells[columnIndex.email!] ?? "",
      role: cells[columnIndex.role!] ?? "",
      license: columnIndex.license !== undefined ? cells[columnIndex.license] ?? "" : "",
      expiration:
        columnIndex.expiration !== undefined ? cells[columnIndex.expiration] ?? "" : "",
    };

    rows.push(row);

    if (!row.name || !row.email || !row.role) {
      errors.push({
        rowNumber,
        message: "Name, Email, and Role are required.",
        raw: row,
      });
      continue;
    }

    const mappedRole = mapRole(row.role);
    if (!mappedRole) {
      errors.push({
        rowNumber,
        message: `Unrecognized role "${row.role}".`,
        raw: row,
      });
      continue;
    }

    const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email);
    if (!emailValid) {
      errors.push({ rowNumber, message: `Invalid email "${row.email}".`, raw: row });
      continue;
    }

    const { firstName, lastName } = splitFullName(row.name);
    if (!firstName) {
      errors.push({ rowNumber, message: "Name could not be parsed.", raw: row });
      continue;
    }

    let licenseExpiration: string | undefined;
    if (row.expiration) {
      licenseExpiration = normalizeExpiration(row.expiration);
      if (!licenseExpiration) {
        errors.push({
          rowNumber,
          message: `Invalid expiration date "${row.expiration}". Use YYYY-MM-DD or MM/DD/YYYY.`,
          raw: row,
        });
        continue;
      }
    }

    prepared.push({
      rowNumber,
      firstName,
      lastName,
      email: row.email.toLowerCase(),
      role: mappedRole,
      driverLicense: row.license || undefined,
      licenseExpiration,
    });
  }

  return { headers: headerCells, rows, prepared, errors };
}
