import { handleApiError } from "@/lib/api/errors";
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
import { mobilePunchSchema } from "@/lib/validations/attendance-mobile";

async function recordBreak(request: Request, type: "BREAK_START" | "BREAK_END") {
  await requireApiRoles(ATTENDANCE_PUNCH_ROLES);
  const session = await requireApiSession();
  const tenantId = await resolveTenantId();
  await ensureTenantExists(tenantId);

  const employee = await requireEmployeeForSession(tenantId, session.user);
  const raw = await request.json().catch(() => ({}));
  const body = mobilePunchSchema.parse(raw);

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
      type === "BREAK_START"
        ? "Break started."
        : "Break ended — you are back on shift.",
  });
}

export async function OPTIONS(request: Request) {
  return handleOptionsRequest(request);
}

/** Mobile §16 — end break and return to working status. */
export async function POST(request: Request) {
  try {
    return await recordBreak(request, "BREAK_END");
  } catch (error) {
    return handleApiError(error);
  }
}
