import { redirect } from "next/navigation";
import { MyScheduleModule } from "@/components/my-schedule/my-schedule-module";
import { enforceRouteAccess } from "@/lib/auth/guards";
import { resolveEmployeeForSession } from "@/lib/employees/resolve-employee";
import { formatFullName } from "@/lib/employees/types";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { ensureRosterSchema } from "@/lib/db/ensure-roster-schema";
import { prisma } from "@/lib/prisma";
import { employeeVisibleShiftFilter, publishAssignedDraftShiftsForEmployee } from "@/lib/shifts/publish";
import { serializeShift } from "@/lib/shifts/types";
import { syncWorkSchedulesForEmployee } from "@/lib/shifts/work-schedule-sync";

const shiftInclude = {
  employee: {
    select: { id: true, firstName: true, lastName: true, employeeCode: true },
  },
} as const;

export default async function MySchedulePage() {
  const session = await enforceRouteAccess("/dashboard/my-schedule");
  const tenantId = session.user.tenantId;

  if (!tenantId) {
    redirect("/dashboard");
  }

  await ensureTenantExists(tenantId);
  await ensureRosterSchema();

  const employee = await resolveEmployeeForSession(tenantId, session.user);

  if (employee) {
    await syncWorkSchedulesForEmployee(tenantId, employee.id);
    await publishAssignedDraftShiftsForEmployee(tenantId, employee.id);
  }

  const shifts = employee
    ? await prisma.shift.findMany({
        where: {
          tenantId,
          employeeId: employee.id,
          status: { in: ["ASSIGNED", "COMPLETED"] },
          ...employeeVisibleShiftFilter,
        },
        include: shiftInclude,
        orderBy: { startTime: "asc" },
      })
    : [];

  return (
    <MyScheduleModule
      initialShifts={shifts.map(serializeShift)}
      initialWeekAnchor={new Date().toISOString()}
      employeeName={
        employee
          ? formatFullName(employee.firstName, employee.lastName)
          : session.user.name
      }
    />
  );
}
