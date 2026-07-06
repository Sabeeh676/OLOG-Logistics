import { handleApiError, ApiError } from "@/lib/api/errors";
import { requireSettingsWriteAccess } from "@/lib/security/api-access";
import { jsonOk } from "@/lib/api/response";
import {
  deleteCompanyHoliday,
  updateCompanyHoliday,
} from "@/lib/holidays/service";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { updateCompanyHolidaySchema } from "@/lib/validations/company-holidays";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function PATCH(request: Request, context: RouteContext) {
  try {
    await requireSettingsWriteAccess();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const { id } = await context.params;
    const body = updateCompanyHolidaySchema.parse(await request.json());

    try {
      const holiday = await updateCompanyHoliday(tenantId, id, body);
      return jsonOk(holiday);
    } catch (error) {
      if (error instanceof Error && error.message === "Holiday not found.") {
        throw new ApiError(404, error.message);
      }
      if (error instanceof Error && error.message.includes("Unique constraint")) {
        throw new ApiError(409, "A holiday already exists on this date.");
      }
      throw error;
    }
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    await requireSettingsWriteAccess();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const { id } = await context.params;

    try {
      await deleteCompanyHoliday(tenantId, id);
      return jsonOk({ message: "Holiday removed." });
    } catch (error) {
      if (error instanceof Error && error.message === "Holiday not found.") {
        throw new ApiError(404, error.message);
      }
      throw error;
    }
  } catch (error) {
    return handleApiError(error);
  }
}
