import { handleApiError } from "@/lib/api/errors";
import { handleOptionsRequest } from "@/lib/api/handle-options";
import { jsonOk } from "@/lib/api/response";
import { requireApiSession } from "@/lib/auth/api-auth";
import { requireEmployeeForSession } from "@/lib/employees/resolve-employee";
import { requireAnyPermission } from "@/lib/security/require-permission";
import { getWeekStart } from "@/lib/shifts/types";
import { listTeamScheduleForWeek } from "@/lib/shifts/team-schedule";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";

export async function OPTIONS(request: Request) {
  return handleOptionsRequest(request);
}

/** Published team shifts for a week — used by employees to browse and request swaps. */
export async function GET(request: Request) {
  try {
    await requireAnyPermission(["field.schedule", "field.marketplace"]);
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const employee = await requireEmployeeForSession(tenantId, session.user);

    const { searchParams } = new URL(request.url);
    const weekStartParam = searchParams.get("weekStart");
    const weekStart = weekStartParam
      ? getWeekStart(new Date(weekStartParam))
      : getWeekStart(new Date());

    const shifts = await listTeamScheduleForWeek(tenantId, weekStart);

    return jsonOk({
      weekStart: weekStart.toISOString(),
      employeeId: employee.id,
      shifts,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
