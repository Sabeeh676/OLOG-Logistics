import { redirect } from "next/navigation";
import { TimecardModule } from "@/components/timecard/timecard-module";
import { getAttendanceSnapshot } from "@/lib/attendance/service";
import { getMonthlyAttendanceSummary } from "@/lib/attendance/summary";
import { currentMonthParam } from "@/lib/attendance/hours";
import { enforceRouteAccess } from "@/lib/auth/guards";
import { formatFullName } from "@/lib/employees/types";
import { requireEmployeeForSession } from "@/lib/employees/resolve-employee";
import { withPrismaRetry } from "@/lib/prisma";
import { syncWorkSchedulesForEmployee } from "@/lib/shifts/work-schedule-sync";
import { getOrGenerateEmployeeTimesheet } from "@/lib/timesheets/service";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";

function todayDateParam(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export default async function TimecardPage() {
  const session = await enforceRouteAccess("/dashboard/timecard");
  const tenantId = session.user.tenantId;

  if (!tenantId) {
    redirect("/dashboard");
  }

  return withPrismaRetry(async () => {
    await ensureTenantExists(tenantId);

    const employee = await requireEmployeeForSession(tenantId, session.user);
    await syncWorkSchedulesForEmployee(tenantId, employee.id);

    const snapshot = await getAttendanceSnapshot(tenantId, employee.id, {
      date: todayDateParam(),
    });
    const summary = await getMonthlyAttendanceSummary(
      tenantId,
      employee.id,
      currentMonthParam()
    );
    const timesheet = await getOrGenerateEmployeeTimesheet(
      tenantId,
      employee.id
    );

    return (
      <TimecardModule
        employeeName={formatFullName(employee.firstName, employee.lastName)}
        initialSnapshot={snapshot}
        initialSummary={summary}
        initialTimesheet={timesheet}
      />
    );
  });
}
