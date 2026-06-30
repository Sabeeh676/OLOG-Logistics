import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiRoles, requireApiSession } from "@/lib/auth/api-auth";
import { TIMESHEET_APPROVE_ROLES } from "@/lib/auth/timesheet-auth";
import { reviewTimecardCorrection } from "@/lib/attendance/corrections";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { reviewTimecardCorrectionSchema } from "@/lib/validations/attendance-corrections";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  try {
    await requireApiRoles(TIMESHEET_APPROVE_ROLES);
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const { id } = await context.params;

    const body = reviewTimecardCorrectionSchema.parse(await request.json());
    const correction = await reviewTimecardCorrection(
      tenantId,
      id,
      session.user.id,
      body
    );

    return jsonOk({
      correction,
      message:
        body.status === "APPROVED"
          ? "Correction approved and time punch updated."
          : "Correction request rejected.",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
