import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { handleOptionsRequest } from "@/lib/api/handle-options";
import { requireApiSession } from "@/lib/auth/api-auth";
import { ensureRosterSchema } from "@/lib/db/ensure-roster-schema";
import { requireEmployeeForSession } from "@/lib/employees/resolve-employee";
import { getEmployeePublishedRoster } from "@/lib/roster/service";
import { requirePermission } from "@/lib/security/require-permission";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { rosterWeekQuerySchema } from "@/lib/validations/roster";

export async function OPTIONS(request: Request) {
  return handleOptionsRequest(request);
}

/** Published roster assignments for the logged-in employee (own row only). */
export async function GET(request: Request) {
  try {
    await requirePermission("field.schedule");
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    await ensureRosterSchema();

    const employee = await requireEmployeeForSession(tenantId, session.user);
    const { searchParams } = new URL(request.url);
    const { weekStart } = rosterWeekQuerySchema.parse({
      weekStart: searchParams.get("weekStart"),
    });

    const roster = await getEmployeePublishedRoster(
      tenantId,
      employee.id,
      weekStart
    );

    return jsonOk(roster);
  } catch (error) {
    return handleApiError(error);
  }
}
