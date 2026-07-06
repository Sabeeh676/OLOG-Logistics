import { handleApiError } from "@/lib/api/errors";
import { jsonCreated, jsonOk } from "@/lib/api/response";
import { requireApiSession } from "@/lib/auth/api-auth";
import { requirePermission } from "@/lib/security/require-permission";
import { createLeaveRequest, listLeaveRequests } from "@/lib/leave/service";
import { notifyLeaveSubmitted } from "@/lib/notifications/workforce";
import { requireEmployeeForSession } from "@/lib/employees/resolve-employee";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { createLeaveRequestSchema } from "@/lib/validations/leave";

export async function GET() {
  try {
    await requirePermission("field.leave");
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const employee = await requireEmployeeForSession(tenantId, session.user);
    const requests = await listLeaveRequests(tenantId, {
      employeeId: employee.id,
    });

    return jsonOk({ requests });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requirePermission("field.leave");
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const employee = await requireEmployeeForSession(tenantId, session.user);
    const body = createLeaveRequestSchema.parse(await request.json());

    const leaveRequest = await createLeaveRequest(tenantId, employee.id, body);

    void notifyLeaveSubmitted(tenantId, leaveRequest).catch((error) => {
      console.error("[notify:leave-submitted]", error);
    });

    return jsonCreated({
      request: leaveRequest,
      balanceWarning: leaveRequest.insufficientBalance,
      message: leaveRequest.insufficientBalance
        ? "Leave request submitted with insufficient balance — flagged for supervisor review."
        : "Leave request submitted for approval.",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
