import { handleApiError } from "@/lib/api/errors";
import { requireSchedulingManageAccess } from "@/lib/security/api-access";
import { requireApiSession } from "@/lib/auth/api-auth";
import { jsonCreated } from "@/lib/api/response";
import { copyWeekShifts } from "@/lib/shifts/copy-week";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { copyWeekShiftsSchema } from "@/lib/validations/communications";

export async function POST(request: Request) {
  try {
    await requireSchedulingManageAccess();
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
