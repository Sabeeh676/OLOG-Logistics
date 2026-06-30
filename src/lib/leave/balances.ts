import type { LeaveType } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

export type LeaveBalanceRecord = {
  id: string;
  tenantId: string;
  employeeId: string;
  leaveType: LeaveType;
  allocated: number;
  used: number;
  available: number;
};

const DEFAULT_ALLOCATIONS: Partial<Record<LeaveType, number>> = {
  PTO: 80,
  SICK: 40,
  VACATION: 40,
  PERSONAL: 24,
};

export const BALANCE_TRACKED_TYPES: LeaveType[] = [
  "PTO",
  "SICK",
  "VACATION",
  "PERSONAL",
];

export function isBalanceTrackedLeaveType(leaveType: LeaveType): boolean {
  return BALANCE_TRACKED_TYPES.includes(leaveType);
}

function serializeBalance(row: {
  id: string;
  tenantId: string;
  employeeId: string;
  leaveType: LeaveType;
  allocated: number;
  used: number;
  available: number;
}): LeaveBalanceRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    employeeId: row.employeeId,
    leaveType: row.leaveType,
    allocated: row.allocated,
    used: row.used,
    available: row.available,
  };
}

export async function ensureLeaveBalances(
  tenantId: string,
  employeeId: string
): Promise<LeaveBalanceRecord[]> {
  const existing = await prisma.leaveBalance.findMany({
    where: { tenantId, employeeId },
  });

  const existingTypes = new Set(existing.map((row) => row.leaveType));
  const missing = BALANCE_TRACKED_TYPES.filter((type) => !existingTypes.has(type));

  if (missing.length > 0) {
    await prisma.leaveBalance.createMany({
      data: missing.map((leaveType) => {
        const allocated = DEFAULT_ALLOCATIONS[leaveType] ?? 0;
        return {
          tenantId,
          employeeId,
          leaveType,
          allocated,
          used: 0,
          available: allocated,
        };
      }),
      skipDuplicates: true,
    });
  }

  const balances = await prisma.leaveBalance.findMany({
    where: { tenantId, employeeId, leaveType: { in: BALANCE_TRACKED_TYPES } },
    orderBy: { leaveType: "asc" },
  });

  return balances.map(serializeBalance);
}

export async function getLeaveBalance(
  tenantId: string,
  employeeId: string,
  leaveType: LeaveType
): Promise<LeaveBalanceRecord | null> {
  if (!isBalanceTrackedLeaveType(leaveType)) {
    return null;
  }

  const balances = await ensureLeaveBalances(tenantId, employeeId);
  return balances.find((balance) => balance.leaveType === leaveType) ?? null;
}

export async function checkLeaveBalanceAvailability(
  tenantId: string,
  employeeId: string,
  leaveType: LeaveType,
  requestedHours: number
): Promise<{ sufficient: boolean; available: number | null }> {
  if (!isBalanceTrackedLeaveType(leaveType)) {
    return { sufficient: true, available: null };
  }

  const balance = await getLeaveBalance(tenantId, employeeId, leaveType);
  if (!balance) {
    return { sufficient: true, available: null };
  }

  return {
    sufficient: balance.available >= requestedHours,
    available: balance.available,
  };
}

export async function applyLeaveBalanceUsage(
  tenantId: string,
  employeeId: string,
  leaveType: LeaveType,
  hours: number
): Promise<void> {
  if (!isBalanceTrackedLeaveType(leaveType)) {
    return;
  }

  await ensureLeaveBalances(tenantId, employeeId);

  const balance = await prisma.leaveBalance.findUnique({
    where: {
      tenantId_employeeId_leaveType: {
        tenantId,
        employeeId,
        leaveType,
      },
    },
  });

  if (!balance) return;

  const used = balance.used + hours;
  const available = balance.allocated - used;

  await prisma.leaveBalance.update({
    where: { id: balance.id },
    data: { used, available },
  });
}
