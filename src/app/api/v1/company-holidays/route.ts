import { handleApiError, ApiError } from "@/lib/api/errors";
import { requireSettingsReadAccess, requireSettingsWriteAccess } from "@/lib/security/api-access";
import { jsonCreated, jsonOk } from "@/lib/api/response";
import {
  createCompanyHoliday,
  listCompanyHolidays,
} from "@/lib/holidays/service";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { createCompanyHolidaySchema } from "@/lib/validations/company-holidays";

export async function GET(request: Request) {
  try {
    await requireSettingsReadAccess();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const { searchParams } = new URL(request.url);
    const yearParam = searchParams.get("year");
    const year = yearParam ? Number(yearParam) : undefined;

    const holidays = await listCompanyHolidays(tenantId, {
      year: Number.isFinite(year) ? year : undefined,
      includeInactive: searchParams.get("includeInactive") === "true",
    });

    return jsonOk(holidays);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireSettingsWriteAccess();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const body = createCompanyHolidaySchema.parse(await request.json());

    try {
      const holiday = await createCompanyHoliday(tenantId, body);
      return jsonCreated(holiday);
    } catch (error) {
      if (error instanceof Error && error.message.includes("Unique constraint")) {
        throw new ApiError(409, "A holiday already exists on this date.");
      }
      throw error;
    }
  } catch (error) {
    return handleApiError(error);
  }
}
