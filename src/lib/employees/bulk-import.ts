import type { UserRole } from "@/lib/auth/types";
import { ROLE_LABELS } from "@/lib/auth/types";
import { allocateNextEmployeeCode } from "@/lib/employees/codes";
import { queueWebhookEvent } from "@/lib/webhooks/dispatch";
import { provisionUserForEmployee } from "@/lib/users/provision-user";
import type {
  CsvImportParseResult,
  CsvImportRowError,
  PreparedEmployeeImport,
} from "@/lib/employees/csv-import";
import { splitFullName } from "@/lib/employees/types";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { prisma } from "@/lib/prisma";
import { withTenant } from "@/lib/tenant/context";

export type BulkImportResult = {
  fileName?: string;
  totalRows: number;
  validRows: number;
  invalidRows: number;
  created: number;
  skipped: number;
  parseErrors: CsvImportRowError[];
  skippedEmails: string[];
  message: string;
};

const FIELD_ALIASES: Record<string, "name" | "email" | "role" | "license" | "expiration"> = {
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

function normalizeHeader(header: string): string {
  return header.trim().toLowerCase().replace(/\s+/g, " ");
}

function mapRole(value: string): Exclude<UserRole, "SYSTEM_ADMIN"> | null {
  const normalized = value.trim().toLowerCase();

  const direct: Record<string, Exclude<UserRole, "SYSTEM_ADMIN">> = {
    employee: "EMPLOYEE",
    driver: "EMPLOYEE",
    "employee / driver": "EMPLOYEE",
    supervisor: "SUPERVISOR",
    "company admin": "COMPANY_ADMIN",
    "company administrator": "COMPANY_ADMIN",
    admin: "COMPANY_ADMIN",
    company_admin: "COMPANY_ADMIN",
    helper: "EMPLOYEE",
    "helper, driver": "EMPLOYEE",
    "helper driver": "EMPLOYEE",
    "delivery associate": "EMPLOYEE",
    da: "EMPLOYEE",
  };

  if (direct[normalized]) return direct[normalized];
  if (/driver|helper|associate|da\b/i.test(normalized)) return "EMPLOYEE";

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

  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;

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

function normalizeCsvRecord(record: Record<string, unknown>): {
  name: string;
  email: string;
  role: string;
  license: string;
  expiration: string;
} {
  const mapped = {
    name: "",
    email: "",
    role: "",
    license: "",
    expiration: "",
  };

  for (const [key, rawValue] of Object.entries(record)) {
    const field = FIELD_ALIASES[normalizeHeader(key)];
    if (!field) continue;
    mapped[field] = String(rawValue ?? "").trim();
  }

  return mapped;
}

/** Validates and maps raw CSV row objects (from PapaParse) into Prisma-ready payloads. */
export function prepareEmployeeImportRows(
  rows: Record<string, unknown>[]
): CsvImportParseResult {
  const prepared: PreparedEmployeeImport[] = [];
  const errors: CsvImportRowError[] = [];
  const parsedRows: CsvImportParseResult["rows"] = [];

  rows.forEach((record, index) => {
    const rowNumber = index + 2;
    const status = String(
      record.Status ?? record.status ?? record.STATUS ?? ""
    )
      .trim()
      .toLowerCase();
    if (status && status !== "active") {
      return;
    }

    let row = normalizeCsvRecord(record);
    if (row.name && row.email && !row.role) {
      row = { ...row, role: "Employee" };
    }

    parsedRows.push({
      rowNumber,
      name: row.name,
      email: row.email,
      role: row.role,
      license: row.license,
      expiration: row.expiration,
    });

    if (!row.name || !row.email || !row.role) {
      errors.push({
        rowNumber,
        message: "Name, Email, and Role are required.",
        raw: row,
      });
      return;
    }

    const mappedRole = mapRole(row.role);
    if (!mappedRole) {
      errors.push({
        rowNumber,
        message: `Unrecognized role "${row.role}".`,
        raw: row,
      });
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email)) {
      errors.push({
        rowNumber,
        message: `Invalid email "${row.email}".`,
        raw: row,
      });
      return;
    }

    const { firstName, lastName } = splitFullName(row.name);
    if (!firstName) {
      errors.push({ rowNumber, message: "Name could not be parsed.", raw: row });
      return;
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
        return;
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
  });

  return {
    headers: Object.keys(rows[0] ?? {}),
    rows: parsedRows,
    prepared,
    errors,
  };
}

/** Bulk-inserts validated employees with duplicate-safe createMany. */
export async function bulkInsertEmployees(
  tenantId: string,
  prepared: PreparedEmployeeImport[],
  fileName?: string
): Promise<BulkImportResult> {
  await ensureTenantExists(tenantId);

  const existingEmployees = await prisma.employee.findMany({
    where: { tenantId },
    select: { email: true },
  });
  const existingEmails = new Set(
    existingEmployees.map((employee) => employee.email.toLowerCase())
  );

  const seenInFile = new Set<string>();
  const toInsert: PreparedEmployeeImport[] = [];
  const skippedEmails: string[] = [];

  for (const row of prepared) {
    if (existingEmails.has(row.email) || seenInFile.has(row.email)) {
      skippedEmails.push(row.email);
      continue;
    }
    seenInFile.add(row.email);
    toInsert.push(row);
  }

  let created = 0;

  if (toInsert.length > 0) {
    for (const row of toInsert) {
      await prisma.$transaction(async (tx) => {
        const employee = await tx.employee.create({
          data: withTenant(tenantId, {
            employeeCode: await allocateNextEmployeeCode(tenantId, tx),
            firstName: row.firstName,
            lastName: row.lastName,
            email: row.email,
            role: row.role,
            driverLicense: row.driverLicense,
            licenseExpiration: row.licenseExpiration
              ? new Date(`${row.licenseExpiration}T00:00:00.000Z`)
              : undefined,
          }),
        });

        await provisionUserForEmployee(
          tenantId,
          {
            id: employee.id,
            email: employee.email,
            role: employee.role,
            firstName: employee.firstName,
            lastName: employee.lastName,
          },
          tx
        );

        queueWebhookEvent(tenantId, "employee.created", {
          employeeId: employee.id,
          employeeCode: employee.employeeCode,
          email: employee.email,
          firstName: employee.firstName,
          lastName: employee.lastName,
          role: employee.role,
        });
      });
      created += 1;
    }
  }

  return {
    fileName,
    totalRows: prepared.length + skippedEmails.length,
    validRows: prepared.length,
    invalidRows: 0,
    created,
    skipped: skippedEmails.length,
    parseErrors: [],
    skippedEmails,
    message:
      created > 0
        ? `Successfully imported ${created} employee${created === 1 ? "" : "s"}.`
        : "No new employees were inserted.",
  };
}

export async function runBulkEmployeeImport(
  tenantId: string,
  rows: Record<string, unknown>[],
  fileName?: string
): Promise<BulkImportResult & { parseErrors: CsvImportRowError[] }> {
  const parsed = prepareEmployeeImportRows(rows);

  if (parsed.rows.length === 0) {
    return {
      fileName,
      totalRows: 0,
      validRows: 0,
      invalidRows: parsed.errors.length,
      created: 0,
      skipped: 0,
      parseErrors: parsed.errors,
      skippedEmails: [],
      message: parsed.errors[0]?.message ?? "No employee rows found in CSV.",
    };
  }

  const insertResult = await bulkInsertEmployees(tenantId, parsed.prepared, fileName);

  return {
    ...insertResult,
    totalRows: parsed.rows.length,
    validRows: parsed.prepared.length,
    invalidRows: parsed.errors.length,
    parseErrors: parsed.errors,
  };
}
