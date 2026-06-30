import { ApiError } from "@/lib/api/errors";
import type { AvailabilityKind } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { parseTimeToMinutes } from "@/lib/shifts/work-schedule-types";
import { withTenant } from "@/lib/tenant/context";
import { serializeAvailability, type AvailabilityRecord } from "@/lib/availability/types";

const availabilityInclude = {
  employee: {
    select: { firstName: true, lastName: true },
  },
} as const;

export async function listAvailability(
  tenantId: string,
  filters?: { employeeId?: string; activeOnly?: boolean }
): Promise<AvailabilityRecord[]> {
  const rows = await prisma.employeeAvailability.findMany({
    where: {
      tenantId,
      ...(filters?.employeeId ? { employeeId: filters.employeeId } : {}),
      ...(filters?.activeOnly === false ? {} : { isActive: true }),
    },
    include: availabilityInclude,
    orderBy: [{ employee: { lastName: "asc" } }, { startMinutes: "asc" }],
  });

  return rows.map(serializeAvailability);
}

export async function createAvailability(
  tenantId: string,
  input: {
    employeeId: string;
    kind?: AvailabilityKind;
    isRecurring: boolean;
    daysOfWeek?: number[];
    specificDate?: string;
    endDate?: string;
    startTime: string;
    endTime: string;
    notes?: string;
  }
): Promise<AvailabilityRecord> {
  const employee = await prisma.employee.findFirst({
    where: { id: input.employeeId, tenantId, isActive: true },
    select: { id: true },
  });

  if (!employee) {
    throw new ApiError(404, "Employee not found.");
  }

  const startMinutes = parseTimeToMinutes(input.startTime);
  const endMinutes = parseTimeToMinutes(input.endTime);

  if (endMinutes <= startMinutes) {
    throw new ApiError(400, "End time must be after start time.");
  }

  if (input.isRecurring) {
    if (!input.daysOfWeek?.length) {
      throw new ApiError(400, "Select at least one day for recurring availability.");
    }
  } else if (!input.specificDate) {
    throw new ApiError(400, "A specific date is required for one-off availability.");
  }

  const row = await prisma.employeeAvailability.create({
    data: withTenant(tenantId, {
      employeeId: input.employeeId,
      kind: input.kind ?? "UNAVAILABLE",
      isRecurring: input.isRecurring,
      daysOfWeek: input.isRecurring
        ? [...new Set(input.daysOfWeek ?? [])].sort((a, b) => a - b)
        : [],
      specificDate: input.specificDate ? new Date(`${input.specificDate}T00:00:00.000Z`) : null,
      endDate: input.endDate ? new Date(`${input.endDate}T00:00:00.000Z`) : null,
      startMinutes,
      endMinutes,
      notes: input.notes?.trim() || null,
      isActive: true,
    }),
    include: availabilityInclude,
  });

  return serializeAvailability(row);
}

export async function deleteAvailability(
  tenantId: string,
  id: string,
  employeeId?: string
): Promise<void> {
  const existing = await prisma.employeeAvailability.findFirst({
    where: {
      id,
      tenantId,
      ...(employeeId ? { employeeId } : {}),
    },
  });

  if (!existing) {
    throw new ApiError(404, "Availability record not found.");
  }

  await prisma.employeeAvailability.update({
    where: { id },
    data: { isActive: false },
  });
}
