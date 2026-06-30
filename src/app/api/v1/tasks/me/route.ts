import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiRoles, requireApiSession } from "@/lib/auth/api-auth";
import { requireEmployeeForSession } from "@/lib/employees/resolve-employee";
import { TASK_READ_ROLES } from "@/lib/tasks/auth";
import { listTasks } from "@/lib/tasks/service";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { listTasksQuerySchema } from "@/lib/validations/tasks";

export async function GET(request: Request) {
  try {
    await requireApiRoles(TASK_READ_ROLES);
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const employee = await requireEmployeeForSession(tenantId, session.user);
    const { searchParams } = new URL(request.url);
    const query = listTasksQuerySchema.parse({
      status: searchParams.get("status") ?? undefined,
    });

    const tasks = await listTasks(tenantId, {
      assigneeId: employee.id,
      status: query.status,
    });

    return jsonOk({ tasks });
  } catch (error) {
    return handleApiError(error);
  }
}
