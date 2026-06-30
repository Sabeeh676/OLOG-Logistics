import { handleApiError, ApiError } from "@/lib/api/errors";
import { jsonCreated, jsonOk } from "@/lib/api/response";
import { requireApiRoles } from "@/lib/auth/api-auth";
import { SHIFT_READ_ROLES, SHIFT_WRITE_ROLES } from "@/lib/auth/shift-auth";
import {
  createAvailability,
  listAvailability,
} from "@/lib/availability/service";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { createAvailabilitySchema } from "@/lib/validations/availability";

export async function GET(request: Request) {
  try {
    await requireApiRoles(SHIFT_READ_ROLES);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const { searchParams } = new URL(request.url);
    const employeeId = searchParams.get("employeeId") ?? undefined;

    const records = await listAvailability(tenantId, { employeeId });
    return jsonOk(records);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireApiRoles(SHIFT_WRITE_ROLES);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const body = createAvailabilitySchema.parse(await request.json());

    if (!body.employeeId) {
      throw new ApiError(400, "employeeId is required.");
    }

    const record = await createAvailability(tenantId, {
      employeeId: body.employeeId,
      kind: body.kind,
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
