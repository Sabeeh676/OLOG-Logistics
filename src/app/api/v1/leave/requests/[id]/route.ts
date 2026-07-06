import { handleApiError, ApiError } from "@/lib/api/errors";
import { requireLeaveApproveAccess, requireLeaveReadAccess } from "@/lib/security/api-access";
import { requireApiSession } from "@/lib/auth/api-auth";
import { jsonOk } from "@/lib/api/response";
import { AUDIT_ACTIONS, AUDIT_ENTITY_TYPES } from "@/lib/audit/types";
import { getRequestAuditMeta } from "@/lib/audit/request-meta";
import { recordAuditLog } from "@/lib/audit/service";
import { sessionHasPermission } from "@/lib/security/require-permission";
import { getLeaveRequest, reviewLeaveRequest } from "@/lib/leave/service";
import { requireEmployeeForSession } from "@/lib/employees/resolve-employee";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { reviewLeaveRequestSchema } from "@/lib/validations/leave";
import { queueWebhookEvent } from "@/lib/webhooks/dispatch";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  try {
    await requireLeaveReadAccess();
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const { id } = await context.params;

    const request = await getLeaveRequest(tenantId, id);
    const isReviewer = await sessionHasPermission(
      session.user,
      "leave.approve"
    );

    if (!isReviewer) {
      const employee = await requireEmployeeForSession(tenantId, session.user);
      if (request.employeeId !== employee.id) {
        throw new ApiError(403, "You can only view your own leave requests.");
      }
    }

    return jsonOk({ request });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    await requireLeaveApproveAccess();
    const session = await requireApiSession();
    const auditMeta = getRequestAuditMeta(request);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const { id } = await context.params;

    const body = reviewLeaveRequestSchema.parse(await request.json());
    const leaveRequest = await reviewLeaveRequest(
      tenantId,
      id,
      session.user.id,
      body
    );

    recordAuditLog({
      tenantId,
      userId: session.user.id,
      action:
        body.status === "APPROVED"
          ? AUDIT_ACTIONS.LEAVE_APPROVED
          : AUDIT_ACTIONS.LEAVE_REJECTED,
      entityType: AUDIT_ENTITY_TYPES.LEAVE_REQUEST,
      entityId: leaveRequest.id,
      ipAndDevice: auditMeta.ipAndDevice,
      afterData: {
        employeeId: leaveRequest.employeeId,
        leaveType: leaveRequest.leaveType,
        startDate: leaveRequest.startDate,
        endDate: leaveRequest.endDate,
        status: leaveRequest.status,
        rejectionNote: leaveRequest.rejectionNote,
      },
    });

    if (body.status === "APPROVED") {
      queueWebhookEvent(tenantId, "leave.approved", {
        leaveRequestId: leaveRequest.id,
        employeeId: leaveRequest.employeeId,
        leaveType: leaveRequest.leaveType,
        startDate: leaveRequest.startDate,
        endDate: leaveRequest.endDate,
        totalHours: leaveRequest.totalHours,
        status: leaveRequest.status,
      });
    }

    return jsonOk({
      request: leaveRequest,
      message:
        body.status === "APPROVED"
          ? "Leave request approved."
          : "Leave request rejected.",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
