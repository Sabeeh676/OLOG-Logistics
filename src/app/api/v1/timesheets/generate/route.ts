import { handleApiError, ApiError } from "@/lib/api/errors";
import { requireTimesheetGenerateAccess, requireTimesheetReadAccess } from "@/lib/security/api-access";
import { requireApiSession } from "@/lib/auth/api-auth";
import { jsonCreated, jsonOk } from "@/lib/api/response";
import { requireEmployeeForSession } from "@/lib/employees/resolve-employee";
import { sessionHasPermission } from "@/lib/security/require-permission";
import { generateTimesheetForEmployee } from "@/lib/timesheets/generate";
import { parsePeriodStartParam } from "@/lib/timesheets/pay-period";
import {
  getOrGenerateEmployeeTimesheet,
  listTeamTimesheets,
} from "@/lib/timesheets/service";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { prisma } from "@/lib/prisma";
import { resolveTenantId } from "@/lib/tenant/context";
import {
  generateTimesheetSchema,
  listTimesheetsQuerySchema,
} from "@/lib/validations/timesheets";

export async function GET(request: Request) {
  try {
    await requireTimesheetReadAccess();
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const { searchParams } = new URL(request.url);
    const query = listTimesheetsQuerySchema.parse({
      status: searchParams.get("status") ?? undefined,
    });

    const isReviewer = await sessionHasPermission(
      session.user,
      "timesheets.approve"
    );

    if (isReviewer) {
      const timesheets = await listTeamTimesheets(tenantId, {
        status: query.status,
      });
      return jsonOk({ timesheets });
    }

    const employee = await requireEmployeeForSession(tenantId, session.user);
    const timesheet = await getOrGenerateEmployeeTimesheet(
      tenantId,
      employee.id,
      {
        periodStart: searchParams.get("periodStart") ?? undefined,
      }
    );

    return jsonOk({ timesheet });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireTimesheetGenerateAccess();
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const body = generateTimesheetSchema.parse(await request.json());
    const isReviewer = await sessionHasPermission(
      session.user,
      "timesheets.approve"
    );

    let employeeId = body.employeeId;
    if (!employeeId) {
      const employee = await requireEmployeeForSession(tenantId, session.user);
      employeeId = employee.id;
    } else if (!isReviewer) {
      const employee = await requireEmployeeForSession(tenantId, session.user);
      if (employee.id !== employeeId) {
        throw new ApiError(403, "You can only generate your own timesheet.");
      }
    } else {
      const employee = await prisma.employee.findFirst({
        where: { id: employeeId, tenantId, isActive: true },
        select: { id: true },
      });
      if (!employee) {
        throw new ApiError(404, "Employee not found.");
      }
    }

    const periodStart = body.periodStart
      ? parsePeriodStartParam(body.periodStart)
      : undefined;

    await generateTimesheetForEmployee(tenantId, employeeId, { periodStart });

    const timesheet = await getOrGenerateEmployeeTimesheet(
      tenantId,
      employeeId,
      body.periodStart ? { periodStart: body.periodStart } : undefined
    );

    return jsonCreated({ timesheet });
  } catch (error) {
    return handleApiError(error);
  }
}
