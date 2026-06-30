import { handleApiError, ApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { AUDIT_ACTIONS, AUDIT_ENTITY_TYPES } from "@/lib/audit/types";
import { getRequestAuditMeta } from "@/lib/audit/request-meta";
import { recordAuditLog } from "@/lib/audit/service";
import { requireApiRoles, requireApiSession } from "@/lib/auth/api-auth";
import { requireEmployeeForSession } from "@/lib/employees/resolve-employee";
import { TASK_UPDATE_OWN_ROLES } from "@/lib/tasks/auth";
import { notifyTaskCompleted } from "@/lib/tasks/notify";
import { completeTask } from "@/lib/tasks/service";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { completeTaskSchema } from "@/lib/validations/tasks";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  try {
    await requireApiRoles(TASK_UPDATE_OWN_ROLES);
    const session = await requireApiSession();
    const auditMeta = getRequestAuditMeta(request);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const { id } = await context.params;

    const employee = await requireEmployeeForSession(tenantId, session.user);
    const body = completeTaskSchema.parse(await request.json());
    const task = await completeTask(tenantId, id, employee.id, body);

    recordAuditLog({
      tenantId,
      userId: session.user.id,
      action: AUDIT_ACTIONS.TASK_COMPLETED,
      entityType: AUDIT_ENTITY_TYPES.TASK,
      entityId: task.id,
      ipAndDevice: auditMeta.ipAndDevice,
      afterData: {
        assigneeId: task.assigneeId,
        title: task.title,
        completionNotes: task.completionNotes,
        photoCount: task.photos.length,
        hasSignature: Boolean(task.signatureUrl),
      },
    });

    void notifyTaskCompleted(tenantId, task).catch((error) => {
      console.error("[notify:task-completed]", error);
    });

    return jsonOk({
      task,
      message: "Task completed with submission.",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
