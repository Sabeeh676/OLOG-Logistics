import { ApiError } from "@/lib/api/errors";
import { formatFullName } from "@/lib/employees/types";
import type { LeaveRequestStatus } from "@/generated/prisma/client";
import {
  calculateLeaveTotalHours,
  datesOverlap,
  parseLeaveDate,
} from "@/lib/leave/hours";
import type { LeaveRequestRecord } from "@/lib/leave/types";
import {
  applyLeaveBalanceUsage,
  checkLeaveBalanceAvailability,
} from "@/lib/leave/balances";
import { prisma } from "@/lib/prisma";

export type LeaveConflict = {
  leaveRequestId: string;
  leaveType: string;
  startDate: string;
  endDate: string;
  employeeName: string;
};

const leaveInclude = {
  employee: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      employeeCode: true,
    },
  },
  approvedBy: {
    select: {
      id: true,
      email: true,
    },
  },
} as const;

export function serializeLeaveRequest(request: {
  id: string;
  tenantId: string;
  employeeId: string;
  leaveType: LeaveRequestRecord["leaveType"];
  startDate: Date;
  endDate: Date;
  totalHours: number;
  status: LeaveRequestRecord["status"];
  reason: string | null;
  approvedById: string | null;
  approvedAt: Date | null;
  rejectionNote: string | null;
  insufficientBalance: boolean;
  createdAt: Date;
  updatedAt: Date;
  employee: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    employeeCode: string;
  };
  approvedBy: { id: string; email: string } | null;
}): LeaveRequestRecord {
  return {
    id: request.id,
    tenantId: request.tenantId,
    employeeId: request.employeeId,
    leaveType: request.leaveType,
    startDate: request.startDate.toISOString().slice(0, 10),
    endDate: request.endDate.toISOString().slice(0, 10),
    totalHours: request.totalHours,
    status: request.status,
    reason: request.reason,
    approvedById: request.approvedById,
    approvedAt: request.approvedAt?.toISOString() ?? null,
    rejectionNote: request.rejectionNote,
    insufficientBalance: request.insufficientBalance,
    createdAt: request.createdAt.toISOString(),
    updatedAt: request.updatedAt.toISOString(),
    employee: request.employee,
    approvedBy: request.approvedBy,
  };
}

export async function findApprovedLeaveConflicts(
  tenantId: string,
  employeeId: string,
  shiftStart: Date,
  shiftEnd: Date
): Promise<LeaveConflict[]> {
  const shiftDayStart = new Date(shiftStart);
  shiftDayStart.setHours(0, 0, 0, 0);
  const shiftDayEnd = new Date(shiftEnd);
  shiftDayEnd.setHours(23, 59, 59, 999);

  const requests = await prisma.leaveRequest.findMany({
    where: {
      tenantId,
      employeeId,
      status: "APPROVED",
      startDate: { lte: shiftDayEnd },
      endDate: { gte: shiftDayStart },
    },
    include: {
      employee: {
        select: { firstName: true, lastName: true },
      },
    },
  });

  return requests
    .filter((request) =>
      datesOverlap(request.startDate, request.endDate, shiftDayStart, shiftDayEnd)
    )
    .map((request) => ({
      leaveRequestId: request.id,
      leaveType: request.leaveType,
      startDate: request.startDate.toISOString().slice(0, 10),
      endDate: request.endDate.toISOString().slice(0, 10),
      employeeName: formatFullName(
        request.employee.firstName,
        request.employee.lastName
      ),
    }));
}

export async function assertNoApprovedLeaveConflict(
  tenantId: string,
  employeeId: string,
  shiftStart: Date,
  shiftEnd: Date
): Promise<void> {
  const conflicts = await findApprovedLeaveConflicts(
    tenantId,
    employeeId,
    shiftStart,
    shiftEnd
  );

  if (conflicts.length === 0) return;

  const conflict = conflicts[0];
  throw new ApiError(
    409,
    `Cannot assign shift: ${conflict.employeeName} has approved ${conflict.leaveType.toLowerCase()} leave from ${conflict.startDate} to ${conflict.endDate}.`,
    { conflicts }
  );
}

export async function listLeaveRequests(
  tenantId: string,
  options?: { status?: LeaveRequestStatus; employeeId?: string }
): Promise<LeaveRequestRecord[]> {
  const requests = await prisma.leaveRequest.findMany({
    where: {
      tenantId,
      ...(options?.status ? { status: options.status } : {}),
      ...(options?.employeeId ? { employeeId: options.employeeId } : {}),
    },
    include: leaveInclude,
    orderBy: [{ createdAt: "desc" }],
  });

  return requests.map(serializeLeaveRequest);
}

export async function getLeaveRequest(
  tenantId: string,
  id: string
): Promise<LeaveRequestRecord> {
  const request = await prisma.leaveRequest.findFirst({
    where: { id, tenantId },
    include: leaveInclude,
  });

  if (!request) {
    throw new ApiError(404, "Leave request not found.");
  }

  return serializeLeaveRequest(request);
}

export async function createLeaveRequest(
  tenantId: string,
  employeeId: string,
  input: {
    leaveType: LeaveRequestRecord["leaveType"];
    startDate: string;
    endDate: string;
    reason?: string;
  }
): Promise<LeaveRequestRecord> {
  const startDate = parseLeaveDate(input.startDate);
  const endDate = parseLeaveDate(input.endDate);

  if (endDate < startDate) {
    throw new ApiError(400, "End date must be on or after start date.");
  }

  const overlapping = await prisma.leaveRequest.findFirst({
    where: {
      tenantId,
      employeeId,
      status: { in: ["PENDING", "APPROVED"] },
      startDate: { lte: endDate },
      endDate: { gte: startDate },
    },
  });

  if (overlapping) {
    throw new ApiError(
      409,
      "You already have a pending or approved leave request overlapping these dates."
    );
  }

  const totalHours = calculateLeaveTotalHours(startDate, endDate);
  const balanceCheck = await checkLeaveBalanceAvailability(
    tenantId,
    employeeId,
    input.leaveType,
    totalHours
  );

  const created = await prisma.leaveRequest.create({
    data: {
      tenantId,
      employeeId,
      leaveType: input.leaveType,
      startDate,
      endDate,
      totalHours,
      reason: input.reason?.trim() || null,
      status: "PENDING",
      insufficientBalance: !balanceCheck.sufficient,
    },
    include: leaveInclude,
  });

  return serializeLeaveRequest(created);
}

export async function reviewLeaveRequest(
  tenantId: string,
  requestId: string,
  reviewerUserId: string,
  input: {
    status: "APPROVED" | "REJECTED";
    rejectionNote?: string;
  }
): Promise<LeaveRequestRecord> {
  const existing = await prisma.leaveRequest.findFirst({
    where: { id: requestId, tenantId },
  });

  if (!existing) {
    throw new ApiError(404, "Leave request not found.");
  }

  if (existing.status !== "PENDING") {
    throw new ApiError(400, "Only pending leave requests can be reviewed.");
  }

  if (input.status === "REJECTED" && !input.rejectionNote?.trim()) {
    throw new ApiError(400, "A rejection note is required.");
  }

  const updated = await prisma.leaveRequest.update({
    where: { id: requestId },
    data: {
      status: input.status,
      approvedById: reviewerUserId,
      approvedAt: new Date(),
      rejectionNote: input.status === "REJECTED" ? input.rejectionNote?.trim() : null,
    },
    include: leaveInclude,
  });

  if (input.status === "APPROVED") {
    await applyLeaveBalanceUsage(
      tenantId,
      existing.employeeId,
      existing.leaveType,
      existing.totalHours
    );
  }

  const serialized = serializeLeaveRequest(updated);

  if (input.status === "APPROVED" || input.status === "REJECTED") {
    const { notifyLeaveStatusUpdated } = await import(
      "@/lib/notifications/workforce"
    );
    void notifyLeaveStatusUpdated(tenantId, serialized).catch((error) => {
      console.error("[notify:leave]", error);
    });
  }

  return serialized;
}
