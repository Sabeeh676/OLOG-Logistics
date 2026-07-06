import { handleApiError, ApiError } from "@/lib/api/errors";
import { requireTasksManageAccess, requireTasksReadAccess, requireTasksUpdateOwnAccess } from "@/lib/security/api-access";
import { requireApiSession } from "@/lib/auth/api-auth";
import { jsonOk } from "@/lib/api/response";
import { AUDIT_ACTIONS, AUDIT_ENTITY_TYPES } from "@/lib/audit/types";
import { getRequestAuditMeta } from "@/lib/audit/request-meta";
import { recordAuditLog } from "@/lib/audit/service";
import { requireEmployeeForSession } from "@/lib/employees/resolve-employee";
import { sessionHasPermission } from "@/lib/security/require-permission";
import { notifyTaskCompleted } from "@/lib/tasks/notify";
import {
  getTask,
  updateOwnTaskStatus,
  updateTask,
} from "@/lib/tasks/service";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import {
  updateOwnTaskStatusSchema,
  updateTaskSchema,
} from "@/lib/validations/tasks";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  try {
    await requireTasksReadAccess();
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const { id } = await context.params;

    const task = await getTask(tenantId, id);
    const isManager = await sessionHasPermission(session.user, "tasks.manage");

    if (!isManager) {
      const employee = await requireEmployeeForSession(tenantId, session.user);
      if (task.assigneeId !== employee.id) {
        throw new ApiError(403, "You can only view tasks assigned to you.");
      }
    }

    return jsonOk({ task });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const { id } = await context.params;
    const body = await request.json();

    const isManager = await sessionHasPermission(session.user, "tasks.manage");

    if (isManager) {
      await requireTasksManageAccess();
      const auditMeta = getRequestAuditMeta(request);
      const input = updateTaskSchema.parse(body);
      const task = await updateTask(tenantId, id, input);

      recordAuditLog({
        tenantId,
        userId: session.user.id,
        action:
          input.status === "CANCELLED"
            ? AUDIT_ACTIONS.TASK_CANCELLED
            : AUDIT_ACTIONS.TASK_UPDATED,
        entityType: AUDIT_ENTITY_TYPES.TASK,
        entityId: task.id,
        ipAndDevice: auditMeta.ipAndDevice,
        afterData: {
          assigneeId: task.assigneeId,
          title: task.title,
          status: task.status,
          priority: task.priority,
        },
      });

      if (input.status === "COMPLETED") {
        void notifyTaskCompleted(tenantId, task).catch((error) => {
          console.error("[notify:task-completed]", error);
        });
      }

      return jsonOk({ task, message: "Task updated." });
    }

    await requireTasksUpdateOwnAccess();
    const employee = await requireEmployeeForSession(tenantId, session.user);
    const input = updateOwnTaskStatusSchema.parse(body);
    const task = await updateOwnTaskStatus(tenantId, id, employee.id, input);

    return jsonOk({
      task,
      message: "Task started.",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
