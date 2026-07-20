import type { Prisma } from "@/generated/prisma/client";
import { ApiError } from "@/lib/api/errors";
import { prisma } from "@/lib/prisma";

/** Client Employee IDs: up to 6 letters/numbers (e.g. 10, 56, AB12). */
export const EMPLOYEE_CODE_MAX_LENGTH = 6;
export const EMPLOYEE_CODE_MIN_LENGTH = 1;
export const EMPLOYEE_CODE_SEQUENCE_START = 10;

const EMPLOYEE_CODE_RE = /^[A-Za-z0-9]{1,6}$/;
const NUMERIC_CODE_RE = /^\d{1,6}$/;

type EmployeeCodeClient = Pick<typeof prisma, "$executeRaw" | "employee">;

export function normalizeEmployeeCode(code: string): string {
  return code.trim().toUpperCase();
}

export function isValidEmployeeCode(code: string): boolean {
  return EMPLOYEE_CODE_RE.test(normalizeEmployeeCode(code));
}

export function assertValidEmployeeCode(code: string): string {
  const normalized = normalizeEmployeeCode(code);
  if (!EMPLOYEE_CODE_RE.test(normalized)) {
    throw new ApiError(
      400,
      "Employee ID must be 1–6 letters or numbers (e.g. 10, 56, AB12)."
    );
  }
  return normalized;
}

async function lockTenantEmployeeCodeAllocation(
  tenantId: string,
  tx: EmployeeCodeClient
): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${tenantId}::text))`;
}

/**
 * Next free numeric Employee ID for a tenant (10, 11, 12…), max 6 digits.
 * Skips non-numeric codes (including legacy EMP-U* values).
 */
export async function allocateNextEmployeeCode(
  tenantId: string,
  tx: EmployeeCodeClient | Prisma.TransactionClient = prisma
): Promise<string> {
  await lockTenantEmployeeCodeAllocation(tenantId, tx);

  const rows = await tx.employee.findMany({
    where: { tenantId },
    select: { employeeCode: true },
  });

  const used = new Set(rows.map((row) => normalizeEmployeeCode(row.employeeCode)));

  let maxNumeric = EMPLOYEE_CODE_SEQUENCE_START - 1;
  for (const row of rows) {
    const code = normalizeEmployeeCode(row.employeeCode);
    if (!NUMERIC_CODE_RE.test(code)) continue;
    const value = Number.parseInt(code, 10);
    if (Number.isFinite(value) && value > maxNumeric) {
      maxNumeric = value;
    }
  }

  let next = Math.max(maxNumeric + 1, EMPLOYEE_CODE_SEQUENCE_START);
  while (next <= 999_999) {
    const candidate = String(next);
    if (!used.has(candidate)) {
      return candidate;
    }
    next += 1;
  }

  throw new ApiError(400, "No free Employee IDs left (max 6 digits).");
}
