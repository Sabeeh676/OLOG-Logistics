import type { SchedulableJobRole } from "@/generated/prisma/client";
import { SCHEDULABLE_JOB_ROLES, isSchedulableJobRole } from "@/lib/employees/job-roles";
import { ensureWorkforceSchedulingSchema } from "@/lib/db/ensure-workforce-schema";
import { prisma, withPrismaRetry } from "@/lib/prisma";

const schedulingEmployeeSelect = {
  id: true,
  firstName: true,
  lastName: true,
  employeeCode: true,
  isActive: true,
  licenseExpiration: true,
  hourlyRate: true,
  jobRole: true,
} as const;

export type SchedulingEmployeeRow = {
  id: string;
  firstName: string;
  lastName: string;
  employeeCode: string;
  isActive: boolean;
  licenseExpiration: Date | null;
  hourlyRate: { toString(): string } | number | null;
  jobRole: SchedulableJobRole | null;
};

export async function listSchedulingEmployees(
  tenantId: string
): Promise<SchedulingEmployeeRow[]> {
  await ensureWorkforceSchedulingSchema();

  return withPrismaRetry(async () => {
    const employees = await prisma.employee.findMany({
      where: {
        tenantId,
        isActive: true,
        jobRole: { in: [...SCHEDULABLE_JOB_ROLES] },
      },
      select: schedulingEmployeeSelect,
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    });

    return employees.filter((employee) => isSchedulableJobRole(employee.jobRole));
  });
}
