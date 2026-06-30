import { handleApiError } from "@/lib/api/errors";
import { jsonCreated, jsonOk } from "@/lib/api/response";
import { requireApiRoles, requireApiSession } from "@/lib/auth/api-auth";
import { ATTENDANCE_PUNCH_ROLES } from "@/lib/auth/attendance-auth";
import {
  createTimecardCorrection,
  listTimecardCorrections,
} from "@/lib/attendance/corrections";
import { requireEmployeeForSession } from "@/lib/employees/resolve-employee";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { createTimecardCorrectionSchema } from "@/lib/validations/attendance-corrections";

export async function GET() {
  try {
    await requireApiRoles(ATTENDANCE_PUNCH_ROLES);
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const employee = await requireEmployeeForSession(tenantId, session.user);
    const corrections = await listTimecardCorrections(tenantId, {
      employeeId: employee.id,
    });

    return jsonOk({ corrections });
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
    const body = createTimecardCorrectionSchema.parse(await request.json());

    const correction = await createTimecardCorrection(
      tenantId,
      employee.id,
      session.user.id,
      body
    );

    return jsonCreated({
      correction,
      message: "Correction request submitted for supervisor approval.",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
