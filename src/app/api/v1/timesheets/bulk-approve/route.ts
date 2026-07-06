import { handleApiError } from "@/lib/api/errors";
import { requireTimesheetApproveAccess } from "@/lib/security/api-access";
import { requireApiSession } from "@/lib/auth/api-auth";
import { jsonCreated } from "@/lib/api/response";
import { bulkApproveTimesheets } from "@/lib/timesheets/bulk-approve";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { bulkApproveTimesheetsSchema } from "@/lib/validations/communications";

export async function POST(request: Request) {
  try {
    await requireTimesheetApproveAccess();
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const body = bulkApproveTimesheetsSchema.parse(await request.json());

    const result = await bulkApproveTimesheets(
      tenantId,
      session.user.id,
      body.timesheetIds
    );

    return jsonCreated({
      ...result,
      message: `Approved ${result.approved} timesheet${result.approved === 1 ? "" : "s"}.`,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
