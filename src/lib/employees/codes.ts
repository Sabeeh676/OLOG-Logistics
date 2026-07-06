import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

export const EMPLOYEE_CODE_PREFIX = "EMP-U";
export const EMPLOYEE_CODE_SEQUENCE_START = 17001;

const SEQUENTIAL_CODE_RE = /^EMP-U(\d+)$/;

type EmployeeCodeClient = Pick<typeof prisma, "$executeRaw" | "employee">;

export function formatEmployeeCode(sequence: number): string {
  return `${EMPLOYEE_CODE_PREFIX}${sequence}`;
}

export function parseSequentialEmployeeCode(code: string): number | null {
  const match = code.match(SEQUENTIAL_CODE_RE);
  if (!match) return null;
  const value = Number.parseInt(match[1], 10);
  return Number.isFinite(value) ? value : null;
}

async function lockTenantEmployeeCodeAllocation(
  tenantId: string,
  tx: EmployeeCodeClient
): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${tenantId}::text))`;
}

/** Next sequential employee ID for a tenant, e.g. EMP-U17001, EMP-U17002. */
export async function allocateNextEmployeeCode(
  tenantId: string,
  tx: EmployeeCodeClient | Prisma.TransactionClient = prisma
): Promise<string> {
  await lockTenantEmployeeCodeAllocation(tenantId, tx);

  const rows = await tx.employee.findMany({
    where: { tenantId },
    select: { employeeCode: true },
  });

  let maxSequence = EMPLOYEE_CODE_SEQUENCE_START - 1;
  for (const row of rows) {
    const sequence = parseSequentialEmployeeCode(row.employeeCode);
    if (sequence !== null && sequence > maxSequence) {
      maxSequence = sequence;
    }
  }

  return formatEmployeeCode(maxSequence + 1);
}
