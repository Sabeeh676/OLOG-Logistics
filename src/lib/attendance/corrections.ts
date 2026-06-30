import { ApiError } from "@/lib/api/errors";
import {
  serializeTimecardCorrection,
  type TimecardCorrectionRecord,
} from "@/lib/attendance/correction-types";
import type { CorrectionRequestStatus } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { generateTimesheetForEmployee } from "@/lib/timesheets/generate";
import { withTenant } from "@/lib/tenant/context";

const correctionInclude = {
  employee: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      employeeCode: true,
      userId: true,
    },
  },
} as const;

export async function listTimecardCorrections(
  tenantId: string,
  options?: { status?: CorrectionRequestStatus; employeeId?: string }
): Promise<TimecardCorrectionRecord[]> {
  const rows = await prisma.timecardCorrection.findMany({
    where: {
      tenantId,
      ...(options?.status ? { status: options.status } : {}),
      ...(options?.employeeId ? { employeeId: options.employeeId } : {}),
    },
    include: correctionInclude,
    orderBy: [{ createdAt: "desc" }],
  });

  return rows.map(serializeTimecardCorrection);
}

export async function createTimecardCorrection(
  tenantId: string,
  employeeId: string,
  userId: string,
  input: {
    requestedType: "CLOCK_IN" | "CLOCK_OUT";
    requestedTime: string;
    reason: string;
    timePunchId?: string;
    shiftId?: string;
    timesheetId?: string;
  }
): Promise<TimecardCorrectionRecord> {
  const requestedTime = new Date(input.requestedTime);
  if (Number.isNaN(requestedTime.getTime())) {
    throw new ApiError(400, "Invalid requested time.");
  }

  if (input.timePunchId) {
    const punch = await prisma.timePunch.findFirst({
      where: {
        id: input.timePunchId,
        tenantId,
        employeeId,
      },
    });
    if (!punch) {
      throw new ApiError(400, "Referenced time punch was not found.");
    }
  }

  if (input.shiftId) {
    const shift = await prisma.shift.findFirst({
      where: { id: input.shiftId, tenantId, employeeId },
    });
    if (!shift) {
      throw new ApiError(400, "Referenced shift was not found.");
    }
  }

  if (input.timesheetId) {
    const timesheet = await prisma.timesheet.findFirst({
      where: { id: input.timesheetId, tenantId, employeeId },
    });
    if (!timesheet) {
      throw new ApiError(400, "Referenced timesheet was not found.");
    }
  }

  const pendingDuplicate = await prisma.timecardCorrection.findFirst({
    where: {
      tenantId,
      employeeId,
      status: "PENDING",
      requestedType: input.requestedType,
      requestedTime,
    },
  });

  if (pendingDuplicate) {
    throw new ApiError(
      409,
      "You already have a pending correction request for this punch time."
    );
  }

  const created = await prisma.timecardCorrection.create({
    data: withTenant(tenantId, {
      employeeId,
      userId,
      timesheetId: input.timesheetId ?? null,
      timePunchId: input.timePunchId ?? null,
      shiftId: input.shiftId ?? null,
      requestedType: input.requestedType,
      requestedTime,
      reason: input.reason.trim(),
      status: "PENDING",
    }),
    include: correctionInclude,
  });

  return serializeTimecardCorrection(created);
}

async function applyApprovedCorrection(
  tenantId: string,
  correction: {
    id: string;
    employeeId: string;
    userId: string;
    timePunchId: string | null;
    shiftId: string | null;
    requestedType: "CLOCK_IN" | "CLOCK_OUT";
    requestedTime: Date;
    employee: { userId: string | null };
  }
): Promise<void> {
  const punchUserId = correction.employee.userId ?? correction.userId;

  if (correction.timePunchId) {
    await prisma.timePunch.update({
      where: { id: correction.timePunchId },
      data: {
        type: correction.requestedType,
        punchedAt: correction.requestedTime,
      },
    });
  } else {
    await prisma.timePunch.create({
      data: withTenant(tenantId, {
        userId: punchUserId,
        employeeId: correction.employeeId,
        shiftId: correction.shiftId,
        type: correction.requestedType,
        punchedAt: correction.requestedTime,
        geofenceStatus: "NOT_APPLICABLE",
      }),
    });
  }

  await generateTimesheetForEmployee(tenantId, correction.employeeId);
}

export async function reviewTimecardCorrection(
  tenantId: string,
  correctionId: string,
  reviewerUserId: string,
  input: {
    status: "APPROVED" | "REJECTED";
    rejectionNote?: string;
  }
): Promise<TimecardCorrectionRecord> {
  const existing = await prisma.timecardCorrection.findFirst({
    where: { id: correctionId, tenantId },
    include: correctionInclude,
  });

  if (!existing) {
    throw new ApiError(404, "Correction request not found.");
  }

  if (existing.status !== "PENDING") {
    throw new ApiError(400, "Only pending correction requests can be reviewed.");
  }

  if (input.status === "REJECTED" && !input.rejectionNote?.trim()) {
    throw new ApiError(400, "A rejection note is required.");
  }

  if (input.status === "APPROVED") {
    await applyApprovedCorrection(tenantId, {
      id: existing.id,
      employeeId: existing.employeeId,
      userId: existing.userId,
      timePunchId: existing.timePunchId,
      shiftId: existing.shiftId,
      requestedType: existing.requestedType as "CLOCK_IN" | "CLOCK_OUT",
      requestedTime: existing.requestedTime,
      employee: existing.employee,
    });
  }

  const updated = await prisma.timecardCorrection.update({
    where: { id: correctionId },
    data: {
      status: input.status,
      reviewedById: reviewerUserId,
      reviewedAt: new Date(),
      rejectionNote:
        input.status === "REJECTED" ? input.rejectionNote?.trim() : null,
    },
    include: correctionInclude,
  });

  return serializeTimecardCorrection(updated);
}
