import { ApiError, handleApiError } from "@/lib/api/errors";
import { jsonCreated } from "@/lib/api/response";
import {
  createTimePunch,
  getAttendanceSnapshot,
} from "@/lib/attendance/service";
import { requireApiRoles, requireApiSession } from "@/lib/auth/api-auth";
import { ATTENDANCE_PUNCH_ROLES } from "@/lib/auth/attendance-auth";
import { requireEmployeeForSession } from "@/lib/employees/resolve-employee";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { handleOptionsRequest } from "@/lib/api/handle-options";
import { mobileClockSchema } from "@/lib/validations/attendance-mobile";

export async function OPTIONS(request: Request) {
  return handleOptionsRequest(request);
}

/** Mobile alias for GPS clock-out (§16). */
export async function POST(request: Request) {
  try {
    await requireApiRoles(ATTENDANCE_PUNCH_ROLES);
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const employee = await requireEmployeeForSession(tenantId, session.user);
    const body = mobileClockSchema.parse(await request.json());

    try {
      const punch = await createTimePunch({
        tenantId,
        userId: session.user.id,
        employeeId: employee.id,
        type: "CLOCK_OUT",
        latitude: body.latitude,
        longitude: body.longitude,
        shiftId: body.shiftId,
        punchedAt: body.timestamp,
        clientRequestId: body.clientRequestId,
      });

      const snapshot = await getAttendanceSnapshot(tenantId, employee.id);

      return jsonCreated({
        punch,
        snapshot,
        message: "Clock-out recorded successfully.",
      });
    } catch (error) {
      if (error instanceof ApiError && error.status === 403) {
        return Response.json(
          {
            error: error.message,
            code: "OUT_OF_BOUNDS",
            details: error.details ?? null,
          },
          { status: 403 }
        );
      }

      throw error;
    }
  } catch (error) {
    return handleApiError(error);
  }
}
