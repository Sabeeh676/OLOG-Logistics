import { handleApiError } from "@/lib/api/errors";
import { handleOptionsRequest } from "@/lib/api/handle-options";
import { jsonOk } from "@/lib/api/response";
import { loadAmazonRosterOverlay } from "@/lib/amazon-imports/roster-overlay";
import { resolveEmployeeForSession } from "@/lib/employees/resolve-employee";
import { requireApiRoles } from "@/lib/auth/api-auth";
import { ensureAmazonImportSchema } from "@/lib/db/ensure-amazon-import-schema";
import { resolveTenantId } from "@/lib/tenant/context";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";

export async function OPTIONS(request: Request) {
  return handleOptionsRequest(request);
}

export async function GET(request: Request) {
  try {
    const session = await requireApiRoles(["COMPANY_ADMIN", "SUPERVISOR", "EMPLOYEE"]);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    await ensureAmazonImportSchema();

    const employee = await resolveEmployeeForSession(tenantId, session.user);
    if (!employee) {
      return jsonOk(null);
    }

    const url = new URL(request.url);
    const weekStart = url.searchParams.get("weekStart") || new Date().toISOString();

    const overlay = await loadAmazonRosterOverlay(
      tenantId,
      {
        firstName: employee.firstName,
        lastName: employee.lastName,
        employeeCode: employee.employeeCode,
      },
      weekStart
    );

    return jsonOk(overlay);
  } catch (error) {
    return handleApiError(error);
  }
}