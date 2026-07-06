import { handleApiError, ApiError } from "@/lib/api/errors";
import { requireTimesheetApproveAccess, requireTimesheetReadAccess, requireTimesheetSubmitAccess } from "@/lib/security/api-access";
import { requireApiSession } from "@/lib/auth/api-auth";
import { jsonOk } from "@/lib/api/response";
import { AUDIT_ACTIONS, AUDIT_ENTITY_TYPES } from "@/lib/audit/types";
import { getRequestAuditMeta } from "@/lib/audit/request-meta";
import { recordAuditLog } from "@/lib/audit/service";
import { requireEmployeeForSession } from "@/lib/employees/resolve-employee";
import { sessionHasPermission } from "@/lib/security/require-permission";
import {
  getTimesheetDetail,
  reviewTimesheet,
  submitTimesheet,
} from "@/lib/timesheets/service";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { reviewTimesheetSchema } from "@/lib/validations/timesheets";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  try {
    await requireTimesheetReadAccess();
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const { id } = await context.params;

    const timesheet = await getTimesheetDetail(tenantId, id);
    const isReviewer = await sessionHasPermission(
      session.user,
      "timesheets.approve"
    );

    if (!isReviewer) {
      const employee = await requireEmployeeForSession(tenantId, session.user);
      if (timesheet.employeeId !== employee.id) {
        throw new ApiError(403, "You can only view your own timesheet.");
      }
    }

    return jsonOk({ timesheet });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    await requireTimesheetApproveAccess();
    const session = await requireApiSession();
    const auditMeta = getRequestAuditMeta(request);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const { id } = await context.params;

    const body = reviewTimesheetSchema.parse(await request.json());
    const timesheet = await reviewTimesheet(tenantId, id, session.user.id, body);

    recordAuditLog({
      tenantId,
      userId: session.user.id,
      action:
        body.status === "APPROVED"
          ? AUDIT_ACTIONS.TIMESHEET_APPROVED
          : AUDIT_ACTIONS.TIMESHEET_REJECTED,
      entityType: AUDIT_ENTITY_TYPES.TIMESHEET,
      entityId: timesheet.id,
      ipAndDevice: auditMeta.ipAndDevice,
      afterData: {
        employeeId: timesheet.employeeId,
        periodStart: timesheet.periodStart,
        periodEnd: timesheet.periodEnd,
        status: timesheet.status,
        totalHours: timesheet.totalHours,
        rejectionNote: body.rejectionNote ?? null,
      },
    });

    return jsonOk({
      timesheet,
      message:
        body.status === "APPROVED"
          ? "Timesheet approved."
          : "Timesheet rejected.",
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const { searchParams } = new URL(request.url);
    if (searchParams.get("action") !== "submit") {
      throw new ApiError(400, "Unsupported action.");
    }

    await requireTimesheetSubmitAccess();
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const { id } = await context.params;

    const employee = await requireEmployeeForSession(tenantId, session.user);
    const timesheet = await submitTimesheet(tenantId, employee.id, id);

    return jsonOk({
      timesheet,
      message: "Timesheet submitted for review.",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
