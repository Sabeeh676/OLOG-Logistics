import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { currentMonthParam } from "@/lib/attendance/hours";
import { getMonthlyAttendanceSummary } from "@/lib/attendance/summary";
import { requireApiRoles, requireApiSession } from "@/lib/auth/api-auth";
import { ATTENDANCE_READ_ROLES } from "@/lib/auth/attendance-auth";
import { requireEmployeeForSession } from "@/lib/employees/resolve-employee";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { attendanceSummaryQuerySchema } from "@/lib/validations/attendance";

/** GET — monthly attendance summary with hours worked and punctuality. */
export async function GET(request: Request) {
  try {
    await requireApiRoles(ATTENDANCE_READ_ROLES);
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const employee = await requireEmployeeForSession(tenantId, session.user);

    const { searchParams } = new URL(request.url);
    const query = attendanceSummaryQuerySchema.parse({
      month: searchParams.get("month") ?? currentMonthParam(),
    });

    const summary = await getMonthlyAttendanceSummary(
      tenantId,
      employee.id,
      query.month
    );

    return jsonOk(summary);
  } catch (error) {
    return handleApiError(error);
  }
}
