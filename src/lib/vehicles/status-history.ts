import type { VehicleStatus } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { withTenant } from "@/lib/tenant/context";
import {
  VEHICLE_STATUS_LABELS,
  type VehicleStatus as AppVehicleStatus,
} from "@/lib/vehicles/types";

export type VehicleStatusHistoryRecord = {
  id: string;
  vehicleId: string;
  status: AppVehicleStatus;
  statusLabel: string;
  note: string;
  startedAt: string;
  endedAt: string | null;
  createdAt: string;
  createdByName: string | null;
};

function toDateOnly(value: Date | string): Date {
  const d = typeof value === "string" ? new Date(value) : new Date(value);
  return new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
  );
}

function dayDiffInclusive(start: Date, end: Date): number {
  const a = toDateOnly(start).getTime();
  const b = toDateOnly(end).getTime();
  if (b < a) return 0;
  return Math.floor((b - a) / 86_400_000) + 1;
}

export function serializeStatusHistory(row: {
  id: string;
  vehicleId: string;
  status: VehicleStatus;
  note: string;
  startedAt: Date;
  endedAt: Date | null;
  createdAt: Date;
  createdBy?: {
    email: string;
    employee?: { firstName: string; lastName: string } | null;
  } | null;
}): VehicleStatusHistoryRecord {
  const createdByName = row.createdBy?.employee
    ? `${row.createdBy.employee.firstName} ${row.createdBy.employee.lastName}`.trim()
    : row.createdBy?.email ?? null;

  return {
    id: row.id,
    vehicleId: row.vehicleId,
    status: row.status as AppVehicleStatus,
    statusLabel:
      VEHICLE_STATUS_LABELS[row.status as AppVehicleStatus] ?? row.status,
    note: row.note,
    startedAt: row.startedAt.toISOString(),
    endedAt: row.endedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    createdByName,
  };
}

export async function listVehicleStatusHistory(
  tenantId: string,
  vehicleId: string
): Promise<VehicleStatusHistoryRecord[]> {
  const rows = await prisma.vehicleStatusHistory.findMany({
    where: { tenantId, vehicleId },
    include: {
      createdBy: {
        select: {
          email: true,
          employee: { select: { firstName: true, lastName: true } },
        },
      },
    },
    orderBy: [{ startedAt: "desc" }, { createdAt: "desc" }],
  });

  return rows.map(serializeStatusHistory);
}

/**
 * Close any open history period, then append the new state with a required note.
 */
export async function appendVehicleStatusHistory(input: {
  tenantId: string;
  vehicleId: string;
  status: VehicleStatus;
  note: string;
  startedAt: Date;
  endedAt?: Date | null;
  createdById?: string | null;
}): Promise<void> {
  const note = input.note.trim();
  if (!note) {
    throw new Error("A note is required for each vehicle state change.");
  }

  const startedAt = toDateOnly(input.startedAt);
  const endedAt =
    input.endedAt != null ? toDateOnly(input.endedAt) : null;

  const open = await prisma.vehicleStatusHistory.findMany({
    where: {
      tenantId: input.tenantId,
      vehicleId: input.vehicleId,
      endedAt: null,
    },
  });

  for (const row of open) {
    const previousEnd =
      toDateOnly(row.startedAt).getTime() >= startedAt.getTime()
        ? toDateOnly(row.startedAt)
        : new Date(startedAt.getTime() - 86_400_000);
    await prisma.vehicleStatusHistory.update({
      where: { id: row.id },
      data: { endedAt: previousEnd },
    });
  }

  await prisma.vehicleStatusHistory.create({
    data: withTenant(input.tenantId, {
      vehicleId: input.vehicleId,
      status: input.status,
      note,
      startedAt,
      endedAt,
      createdById: input.createdById ?? null,
    }),
  });
}

export function computeGroundedInactiveDays(
  intervals: Array<{ startedAt: Date; endedAt: Date | null }>,
  asOf: Date = new Date()
): number {
  let total = 0;
  const endCap = toDateOnly(asOf);

  for (const interval of intervals) {
    const start = toDateOnly(interval.startedAt);
    const end = interval.endedAt ? toDateOnly(interval.endedAt) : endCap;
    const cappedEnd = end > endCap ? endCap : end;
    total += dayDiffInclusive(start, cappedEnd);
  }

  return total;
}

export function computeInServiceDays(input: {
  inServiceAt: Date | null;
  offboardedAt: Date | null;
  groundedInactiveIntervals: Array<{ startedAt: Date; endedAt: Date | null }>;
  asOf?: Date;
}): {
  lifespanDays: number;
  groundedInactiveDays: number;
  inServiceDays: number;
  inServiceAt: Date | null;
} {
  const asOf = toDateOnly(input.asOf ?? new Date());
  if (!input.inServiceAt) {
    return {
      lifespanDays: 0,
      groundedInactiveDays: 0,
      inServiceDays: 0,
      inServiceAt: null,
    };
  }

  const start = toDateOnly(input.inServiceAt);
  const end = input.offboardedAt ? toDateOnly(input.offboardedAt) : asOf;
  const lifespanDays = dayDiffInclusive(start, end < start ? start : end);
  const groundedInactiveDays = computeGroundedInactiveDays(
    input.groundedInactiveIntervals,
    end
  );

  return {
    lifespanDays,
    groundedInactiveDays,
    inServiceDays: Math.max(0, lifespanDays - groundedInactiveDays),
    inServiceAt: start,
  };
}
