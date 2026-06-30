import { handleApiError, ApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiRoles } from "@/lib/auth/api-auth";
import {
  TENANT_SETTINGS_READ_ROLES,
  TENANT_SETTINGS_WRITE_ROLES,
} from "@/lib/auth/settings-auth";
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
    await requireApiRoles(TENANT_SETTINGS_WRITE_ROLES);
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
    await requireApiRoles(TENANT_SETTINGS_WRITE_ROLES);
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
