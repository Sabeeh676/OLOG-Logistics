import { ApiError } from "@/lib/api/errors";
import { prisma } from "@/lib/prisma";
import { assertEmployeeAssignableToShift } from "@/lib/shifts/compliance";
import { resolveShiftPublishFields } from "@/lib/shifts/publish";
import { deriveShiftStatus, serializeShift } from "@/lib/shifts/types";
import { withTenant } from "@/lib/tenant/context";

const shiftInclude = {
  employee: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      employeeCode: true,
    },
  },
} as const;

export type CopyWeekResult = {
  copied: number;
  skipped: number;
  shifts: ReturnType<typeof serializeShift>[];
  warnings: string[];
};

function parseWeekStart(value: string): Date {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new ApiError(400, "Invalid week start date.");
  }
  date.setHours(0, 0, 0, 0);
  return date;
}

export async function copyWeekShifts(
  tenantId: string,
  sourceWeekStartInput: string,
  targetWeekStartInput: string
): Promise<CopyWeekResult> {
  const sourceWeekStart = parseWeekStart(sourceWeekStartInput);
  const targetWeekStart = parseWeekStart(targetWeekStartInput);

  const sourceWeekEnd = new Date(sourceWeekStart);
  sourceWeekEnd.setDate(sourceWeekEnd.getDate() + 7);

  const offsetMs = targetWeekStart.getTime() - sourceWeekStart.getTime();

  const sourceShifts = await prisma.shift.findMany({
    where: {
      tenantId,
      status: { not: "CANCELLED" },
      startTime: { gte: sourceWeekStart, lt: sourceWeekEnd },
    },
    orderBy: { startTime: "asc" },
  });

  if (sourceShifts.length === 0) {
    throw new ApiError(400, "No shifts found in the source week to copy.");
  }

  const created: ReturnType<typeof serializeShift>[] = [];
  const warnings: string[] = [];
  let skipped = 0;

  for (const shift of sourceShifts) {
    const startTime = new Date(shift.startTime.getTime() + offsetMs);
    const endTime = new Date(shift.endTime.getTime() + offsetMs);
    const assignedEmployeeId = shift.employeeId;

    try {
      await assertEmployeeAssignableToShift(tenantId, assignedEmployeeId, {
        startTime,
        endTime,
      });
    } catch (error) {
      skipped += 1;
      warnings.push(
        error instanceof Error
          ? `Skipped shift on ${startTime.toLocaleDateString()}: ${error.message}`
          : `Skipped a shift on ${startTime.toLocaleDateString()}.`
      );
      continue;
    }

    const status = deriveShiftStatus(assignedEmployeeId, shift.status);
    const publishFields = await resolveShiftPublishFields(tenantId, {
      hasAssignee: Boolean(assignedEmployeeId),
    });

    const newShift = await prisma.shift.create({
      data: withTenant(tenantId, {
        employeeId: assignedEmployeeId ?? undefined,
        locationId: shift.locationId ?? undefined,
        startTime,
        endTime,
        locationName: shift.locationName,
        notes: shift.notes,
        shiftType: shift.shiftType,
        breakMinutes: shift.breakMinutes,
        isOpen: shift.isOpen,
        status,
        publishedAt: publishFields.publishedAt,
        publishedByUserId: publishFields.publishedByUserId,
      }),
      include: shiftInclude,
    });

    created.push(serializeShift(newShift));
  }

  return {
    copied: created.length,
    skipped,
    shifts: created,
    warnings,
  };
}
