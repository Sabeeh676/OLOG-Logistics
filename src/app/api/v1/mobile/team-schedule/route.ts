import { handleApiError, ApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireCoordinatorSession } from "@/lib/auth/dispatcher-auth";
import { SCHEDULABLE_JOB_ROLE_LABELS } from "@/lib/employees/job-roles";
import { formatFullName } from "@/lib/employees/types";
import { listSchedulingEmployees } from "@/lib/scheduling/scheduling-employees";
import { getWeekStart } from "@/lib/shifts/types";
import { serializeShift } from "@/lib/shifts/types";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { prisma } from "@/lib/prisma";
import { resolveTenantId } from "@/lib/tenant/context";
import { handleOptionsRequest } from "@/lib/api/handle-options";

export async function OPTIONS(request: Request) {
  return handleOptionsRequest(request);
}

/** Mobile — team schedule for coordinators (dispatchers, supervisors via web). */
export async function GET(request: Request) {
  try {
    await requireCoordinatorSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const { searchParams } = new URL(request.url);
    const weekStartInput = searchParams.get("weekStart");
    const weekStart = weekStartInput
      ? new Date(weekStartInput)
      : getWeekStart(new Date());

    if (Number.isNaN(weekStart.getTime())) {
      throw new ApiError(400, "Invalid weekStart.");
    }

    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 7);

    const [shifts, employees] = await Promise.all([
      prisma.shift.findMany({
        where: {
          tenantId,
          startTime: { gte: weekStart, lt: weekEnd },
          status: { not: "CANCELLED" },
        },
        include: {
          employee: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              employeeCode: true,
              jobRole: true,
            },
          },
        },
        orderBy: { startTime: "asc" },
      }),
      listSchedulingEmployees(tenantId),
    ]);

    return jsonOk({
      weekStart: weekStart.toISOString(),
      weekEnd: weekEnd.toISOString(),
      shifts: shifts.map(serializeShift),
      employees: employees.map((employee) => ({
        id: employee.id,
        label: formatFullName(employee.firstName, employee.lastName),
        employeeCode: employee.employeeCode,
        jobRole: employee.jobRole,
        jobRoleLabel: employee.jobRole
          ? SCHEDULABLE_JOB_ROLE_LABELS[employee.jobRole]
          : null,
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
