import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiRoles, requireApiSession } from "@/lib/auth/api-auth";
import { requireEmployeeForSession } from "@/lib/employees/resolve-employee";
import { TASK_READ_ROLES } from "@/lib/tasks/auth";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import {
  listEmployeeWorkItems,
  updateEmployeeWorkItemStatus,
} from "@/lib/work-items/service";
import { z } from "zod";

const updateWorkItemSchema = z.object({
  kind: z.enum(["SHIFT", "DISPATCH"]),
  id: z.string().uuid(),
  status: z.enum(["ACKNOWLEDGED", "IN_PROGRESS", "COMPLETED", "UNABLE"]),
  notes: z.string().trim().max(500).optional(),
});

export async function GET() {
  try {
    await requireApiRoles(TASK_READ_ROLES);
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const employee = await requireEmployeeForSession(tenantId, session.user);
    const items = await listEmployeeWorkItems(tenantId, employee.id);

    return jsonOk({ items });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    await requireApiRoles(TASK_READ_ROLES);
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const employee = await requireEmployeeForSession(tenantId, session.user);
    const body = updateWorkItemSchema.parse(await request.json());
    const item = await updateEmployeeWorkItemStatus(tenantId, employee.id, body);

    return jsonOk({ item, message: "Status updated." });
  } catch (error) {
    return handleApiError(error);
  }
}
