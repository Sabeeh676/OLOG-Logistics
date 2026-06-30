import { handleApiError } from "@/lib/api/errors";
import { jsonCreated, jsonOk } from "@/lib/api/response";
import { requireApiRoles, requireApiSession } from "@/lib/auth/api-auth";
import { LEAVE_SUBMIT_ROLES } from "@/lib/leave/auth";
import {
  createAvailability,
  deleteAvailability,
  listAvailability,
} from "@/lib/availability/service";
import { requireEmployeeForSession } from "@/lib/employees/resolve-employee";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { createAvailabilitySchema } from "@/lib/validations/availability";

export async function GET() {
  try {
    await requireApiRoles(LEAVE_SUBMIT_ROLES);
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const employee = await requireEmployeeForSession(tenantId, session.user);
    const records = await listAvailability(tenantId, { employeeId: employee.id });

    return jsonOk(records);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireApiRoles(LEAVE_SUBMIT_ROLES);
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const employee = await requireEmployeeForSession(tenantId, session.user);
    const body = createAvailabilitySchema.parse(await request.json());

    const record = await createAvailability(tenantId, {
      employeeId: employee.id,
      kind: body.kind ?? "UNAVAILABLE",
      isRecurring: body.isRecurring,
      daysOfWeek: body.daysOfWeek,
      specificDate: body.specificDate,
      endDate: body.endDate,
      startTime: body.startTime,
      endTime: body.endTime,
      notes: body.notes,
    });

    return jsonCreated(record);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    await requireApiRoles(LEAVE_SUBMIT_ROLES);
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const employee = await requireEmployeeForSession(tenantId, session.user);
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id) {
      return handleApiError(new Error("id query parameter is required."));
    }

    await deleteAvailability(tenantId, id, employee.id);
    return jsonOk({ message: "Availability removed." });
  } catch (error) {
    return handleApiError(error);
  }
}
