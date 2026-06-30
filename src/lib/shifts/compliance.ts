import { ApiError } from "@/lib/api/errors";
import { findAvailabilityConflicts } from "@/lib/availability/conflicts";
import { isSchedulableJobRole, SCHEDULABLE_JOB_ROLE_LABELS } from "@/lib/employees/job-roles";
import { isDriverCompliant } from "@/lib/dispatch/compliance-utils";
import { assertEmployeeOnboardingComplete } from "@/lib/hr/onboarding";
import { assertNoApprovedLeaveConflict } from "@/lib/leave/service";
import { ensureWorkforceSchedulingSchema } from "@/lib/db/ensure-workforce-schema";
import {
  assertSchedulingHoursCompliance,
  type SchedulingAcknowledgmentType,
} from "@/lib/shifts/hours-compliance";
import { prisma } from "@/lib/prisma";

export { isDriverCompliant as isEmployeeShiftCompliant } from "@/lib/dispatch/compliance-utils";

export type ShiftAssignmentOptions = {
  acknowledgments?: SchedulingAcknowledgmentType[];
  acknowledgedByUserId?: string;
  excludeShiftId?: string;
};

export async function assertEmployeeAssignableToShift(
  tenantId: string,
  assignedEmployeeId: string | null | undefined,
  shiftWindow?: {
    startTime: Date;
    endTime: Date;
    breakMinutes?: number;
    shiftId?: string;
  },
  options?: ShiftAssignmentOptions
): Promise<void> {
  if (!assignedEmployeeId) return;

  await ensureWorkforceSchedulingSchema();

  const employee = await prisma.employee.findFirst({
    where: { id: assignedEmployeeId, tenantId },
    select: {
      isActive: true,
      licenseExpiration: true,
      firstName: true,
      lastName: true,
      jobRole: true,
    },
  });

  if (!employee) {
    throw new ApiError(404, "Employee not found for this company.");
  }

  if (!isSchedulableJobRole(employee.jobRole)) {
    throw new ApiError(
      400,
      "Only employees with a schedulable role (Driver, Lead Driver, or Dispatcher) can be assigned to shifts."
    );
  }

  if (!isDriverCompliant(employee)) {
    throw new ApiError(
      400,
      "Cannot assign a shift to an employee with an expired license or inactive status."
    );
  }

  await assertEmployeeOnboardingComplete(tenantId, assignedEmployeeId);

  if (shiftWindow) {
    await assertNoApprovedLeaveConflict(
      tenantId,
      assignedEmployeeId,
      shiftWindow.startTime,
      shiftWindow.endTime
    );

    const conflicts = await findAvailabilityConflicts(
      tenantId,
      assignedEmployeeId,
      shiftWindow.startTime,
      shiftWindow.endTime
    );

    if (conflicts.length > 0) {
      const note = conflicts[0]?.notes?.trim();
      throw new ApiError(
        400,
        note
          ? `Employee marked unavailable: ${note}`
          : "Employee marked unavailable during this shift time (Deputy-style availability conflict)."
      );
    }

    await assertSchedulingHoursCompliance({
      tenantId,
      employeeId: assignedEmployeeId,
      shift: {
        startTime: shiftWindow.startTime,
        endTime: shiftWindow.endTime,
        breakMinutes: shiftWindow.breakMinutes,
      },
      excludeShiftId: options?.excludeShiftId ?? shiftWindow.shiftId,
      acknowledgments: options?.acknowledgments,
      acknowledgedByUserId: options?.acknowledgedByUserId,
      shiftIdForRecord: shiftWindow.shiftId,
    });
  }
}

export function formatSchedulableRoleLabel(
  jobRole: string | null | undefined
): string | null {
  if (!jobRole || !isSchedulableJobRole(jobRole as never)) return null;
  return SCHEDULABLE_JOB_ROLE_LABELS[jobRole as keyof typeof SCHEDULABLE_JOB_ROLE_LABELS];
}
