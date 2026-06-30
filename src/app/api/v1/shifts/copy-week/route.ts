import { handleApiError } from "@/lib/api/errors";
import { jsonCreated } from "@/lib/api/response";
import { requireApiRoles, requireApiSession } from "@/lib/auth/api-auth";
import { SHIFT_WRITE_ROLES } from "@/lib/auth/shift-auth";
import { copyWeekShifts } from "@/lib/shifts/copy-week";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { copyWeekShiftsSchema } from "@/lib/validations/communications";

export async function POST(request: Request) {
  try {
    await requireApiRoles(SHIFT_WRITE_ROLES);
    await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const body = copyWeekShiftsSchema.parse(await request.json());

    const result = await copyWeekShifts(
      tenantId,
      body.sourceWeekStart,
      body.targetWeekStart
    );

    return jsonCreated(result);
  } catch (error) {
    return handleApiError(error);
  }
}
