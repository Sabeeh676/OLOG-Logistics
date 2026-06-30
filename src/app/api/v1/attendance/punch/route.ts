import { handleApiError } from "@/lib/api/errors";
import { jsonCreated, jsonOk } from "@/lib/api/response";
import {
  createTimePunch,
  getAttendanceSnapshot,
} from "@/lib/attendance/service";
import { requireApiRoles, requireApiSession } from "@/lib/auth/api-auth";
import {
  ATTENDANCE_PUNCH_ROLES,
  ATTENDANCE_READ_ROLES,
} from "@/lib/auth/attendance-auth";
import { requireEmployeeForSession } from "@/lib/employees/resolve-employee";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import {
  createTimePunchSchema,
  listTimePunchesQuerySchema,
} from "@/lib/validations/attendance";

/** GET — current punch status + today's punches. POST — record a new punch. */
export async function GET(request: Request) {
  try {
    await requireApiRoles(ATTENDANCE_READ_ROLES);
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const employee = await requireEmployeeForSession(tenantId, session.user);

    const { searchParams } = new URL(request.url);
    const query = listTimePunchesQuerySchema.parse({
      date: searchParams.get("date") ?? undefined,
      limit: searchParams.get("limit") ?? undefined,
    });

    const snapshot = await getAttendanceSnapshot(tenantId, employee.id, {
      date: query.date,
    });

    return jsonOk(snapshot);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireApiRoles(ATTENDANCE_PUNCH_ROLES);
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const employee = await requireEmployeeForSession(tenantId, session.user);
    const body = createTimePunchSchema.parse(await request.json());

    const punch = await createTimePunch({
      tenantId,
      userId: session.user.id,
      employeeId: employee.id,
      type: body.type,
      latitude: body.latitude,
      longitude: body.longitude,
      shiftId: body.shiftId,
    });

    const snapshot = await getAttendanceSnapshot(tenantId, employee.id);

    return jsonCreated({ punch, snapshot });
  } catch (error) {
    return handleApiError(error);
  }
}
