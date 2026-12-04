import { SchedulingModule } from "@/components/scheduling/scheduling-module";
import { enforceCoordinatorAccess } from "@/lib/auth/guards";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { prisma } from "@/lib/prisma";
import { ensureShiftPublishBackfill } from "@/lib/shifts/publish";
import {
  scheduleInclude,
  syncAllActiveWorkSchedules,
} from "@/lib/shifts/work-schedule-sync";
import { serializeWorkSchedule } from "@/lib/shifts/work-schedule-types";
import { serializeShift, toAssignableShiftEmployee } from "@/lib/shifts/types";
import { listShiftTemplates } from "@/lib/shift-templates/service";
import { getTenantSettings } from "@/lib/tenant-settings/service";
import { reconcileAllTenantWorkSchedules } from "@/lib/availability/prune-work-schedule-conflicts";
import { loadSchedulingCalendarContext } from "@/lib/scheduling/calendar-context";
import { publishDraftShiftsWithClockIns } from "@/lib/scheduling/work-overrides";
import { listSchedulingEmployees } from "@/lib/scheduling/scheduling-employees";
import { loadEmployeeHoursSummaries } from "@/lib/scheduling/employee-hours-summary";
import type { RouteBoard } from "@/lib/amazon-imports/operations";
import { loadAmazonOperations } from "@/lib/amazon-imports/operations-service";
import { ensureAmazonImportSchema } from "@/lib/db/ensure-amazon-import-schema";
import { ensureWorkforceSchedulingSchema } from "@/lib/db/ensure-workforce-schema";
import { ensureRosterSchema } from "@/lib/db/ensure-roster-schema";
import { withPrismaRetry } from "@/lib/prisma";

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

export default async function SchedulingPage() {
  const session = await enforceCoordinatorAccess();
  const canManage =
    ["COMPANY_ADMIN", "SUPERVISOR"].includes(session.user.role) ||
    session.user.jobRole === "DISPATCHER";
  const tenantId = session.user.tenantId;

  if (!tenantId) {
    return (
      <div className="rounded-xl border border-border bg-white p-8 shadow-sm">
        <h2 className="text-xl font-bold text-navy">Scheduling</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Select a tenant context to manage shifts.
        </p>
      </div>
    );
  }

  await ensureTenantExists(tenantId);
  await ensureWorkforceSchedulingSchema();
  await ensureRosterSchema();
  await ensureShiftPublishBackfill(tenantId);
  await reconcileAllTenantWorkSchedules(tenantId);
  await publishDraftShiftsWithClockIns(tenantId);
  await syncAllActiveWorkSchedules(tenantId);

  const [shifts, employees, workSchedules, locations, shiftTemplates, tenantSettings, calendarContext] =
    await Promise.all([
    withPrismaRetry(() =>
      prisma.shift.findMany({
        where: { tenantId },
        include: shiftInclude,
        orderBy: { startTime: "asc" },
      })
    ),
    listSchedulingEmployees(tenantId),
    withPrismaRetry(() =>
      prisma.employeeWorkSchedule.findMany({
        where: { tenantId, isActive: true },
        include: scheduleInclude,
        orderBy: [{ employee: { lastName: "asc" } }, { startMinutes: "asc" }],
      })
    ),
    withPrismaRetry(() =>
      prisma.location.findMany({
        where: { tenantId, isActive: true },
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      })
    ),
    listShiftTemplates(tenantId),
    getTenantSettings(tenantId),
    loadSchedulingCalendarContext(tenantId),
  ]);

  const employeeRates = Object.fromEntries(
    employees.map((employee) => [
      employee.id,
      employee.hourlyRate !== null && employee.hourlyRate !== undefined
        ? Number(employee.hourlyRate)
        : 0,
    ])
  );

  const hoursByEmployeeId = await withPrismaRetry(() =>
    loadEmployeeHoursSummaries(
      tenantId,
      employees.map((employee) => employee.id)
    )
  );

  let amazonRoutes: RouteBoard | null = null;
  try {
    await ensureAmazonImportSchema();
    amazonRoutes = (await loadAmazonOperations(tenantId)).routes;
  } catch (error) {
    console.error("[scheduling] amazon route count", error);
  }

  return (
    <SchedulingModule
      initialShifts={shifts.map(serializeShift)}
      initialWorkSchedules={workSchedules.map(serializeWorkSchedule)}
      initialShiftTemplates={shiftTemplates}
      employees={employees.map(toAssignableShiftEmployee)}
      employeeRates={employeeRates}
      hoursByEmployeeId={hoursByEmployeeId}
      locations={locations}
      canManage={canManage}
      requireSchedulePublish={tenantSettings.requireSchedulePublish}
      initialAvailability={calendarContext.availability}
      initialLeave={calendarContext.leave}
      initialWorkedShiftIds={calendarContext.workedShiftIds}
      initialWorkedDayKeys={calendarContext.workedDayKeys}
      tenantName={session.user.tenantName}
      initialWeekAnchor={new Date().toISOString()}
      amazonRoutes={amazonRoutes}
    />
  );
}
