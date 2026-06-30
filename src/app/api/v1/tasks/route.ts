import { handleApiError } from "@/lib/api/errors";
import { jsonCreated, jsonOk } from "@/lib/api/response";
import { AUDIT_ACTIONS, AUDIT_ENTITY_TYPES } from "@/lib/audit/types";
import { getRequestAuditMeta } from "@/lib/audit/request-meta";
import { recordAuditLog } from "@/lib/audit/service";
import { requireApiRoles, requireApiSession } from "@/lib/auth/api-auth";
import { TASK_MANAGE_ROLES } from "@/lib/tasks/auth";
import { notifyTaskAssigned } from "@/lib/tasks/notify";
import { createTask, listTasks } from "@/lib/tasks/service";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { createTaskSchema, listTasksQuerySchema } from "@/lib/validations/tasks";

export async function GET(request: Request) {
  try {
    await requireApiRoles(TASK_MANAGE_ROLES);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const { searchParams } = new URL(request.url);
    const query = listTasksQuerySchema.parse({
      status: searchParams.get("status") ?? undefined,
      assigneeId: searchParams.get("assigneeId") ?? undefined,
    });

    const tasks = await listTasks(tenantId, {
      status: query.status,
      assigneeId: query.assigneeId,
    });

    return jsonOk({ tasks });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireApiRoles(TASK_MANAGE_ROLES);
    const session = await requireApiSession();
    const auditMeta = getRequestAuditMeta(request);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const body = createTaskSchema.parse(await request.json());
    const task = await createTask(tenantId, session.user.id, body);

    recordAuditLog({
      tenantId,
      userId: session.user.id,
      action: AUDIT_ACTIONS.TASK_CREATED,
      entityType: AUDIT_ENTITY_TYPES.TASK,
      entityId: task.id,
      ipAndDevice: auditMeta.ipAndDevice,
      afterData: {
        assigneeId: task.assigneeId,
        title: task.title,
        priority: task.priority,
        dueDate: task.dueDate,
        recurrenceType: task.recurrenceType,
        shiftId: task.shiftId,
      },
    });

    void notifyTaskAssigned(tenantId, task).catch((error) => {
      console.error("[notify:task-assigned]", error);
    });

    return jsonCreated({
      task,
      message:
        body.recurrenceType && body.recurrenceType !== "NONE"
          ? "Recurring task series created."
          : "Task assigned successfully.",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
