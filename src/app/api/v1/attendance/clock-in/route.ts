import { z } from "zod";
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

async function recordMobilePunch(
  request: Request,
  type: "CLOCK_IN" | "CLOCK_OUT"
) {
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
      type,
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
      message:
        type === "CLOCK_IN"
          ? "Clock-in recorded successfully."
          : "Clock-out recorded successfully.",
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
}

export async function OPTIONS(request: Request) {
  return handleOptionsRequest(request);
}

/** Mobile alias for GPS clock-in (§16). */
export async function POST(request: Request) {
  try {
    return await recordMobilePunch(request, "CLOCK_IN");
  } catch (error) {
    return handleApiError(error);
  }
}
