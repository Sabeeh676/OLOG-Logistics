import { handleApiError, ApiError } from "@/lib/api/errors";
import { requireEmployeesViewAccess } from "@/lib/security/api-access";
import { jsonOk } from "@/lib/api/response";
import {
  requireApiSession,
} from "@/lib/auth/api-auth";
import { enrichSessionUser } from "@/lib/auth/dispatcher-auth";
import { ensureSecurityProfilesSchema } from "@/lib/db/ensure-security-profiles-schema";
import { prisma } from "@/lib/prisma";
import { resolveTenantId } from "@/lib/tenant/context";
import {
  listUserWorkforceRoles,
  setUserWorkforceRoles,
} from "@/lib/security/service";
import { requirePermission } from "@/lib/security/require-permission";
import {
  serializeWorkforceRoles,
  setWorkforceRolesSchema,
} from "@/lib/validations/security";
import type { WorkforceRoleSlug } from "@/lib/security/permissions";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  try {
    await ensureSecurityProfilesSchema();
    await requireEmployeesViewAccess();
    const tenantId = await resolveTenantId();
    const { id } = await context.params;

    const employee = await prisma.employee.findFirst({
      where: { id, tenantId },
      select: { userId: true },
    });

    if (!employee) {
      throw new ApiError(404, "Employee not found");
    }

    if (!employee.userId) {
      return jsonOk(serializeWorkforceRoles([]));
    }

    const roleSlugs = await listUserWorkforceRoles(tenantId, employee.userId);
    return jsonOk(serializeWorkforceRoles(roleSlugs));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    await ensureSecurityProfilesSchema();
    const session = await requireApiSession();
    const user = await enrichSessionUser(session.user);
    await requirePermission("employees.manage", user);
    const tenantId = await resolveTenantId();
    const { id } = await context.params;

    const employee = await prisma.employee.findFirst({
      where: { id, tenantId },
      select: { userId: true, role: true },
    });

    if (!employee) {
      throw new ApiError(404, "Employee not found");
    }

    if (employee.role === "COMPANY_ADMIN") {
      throw new ApiError(400, "Workforce roles cannot be changed for company admins.");
    }

    if (!employee.userId) {
      throw new ApiError(
        400,
        "This employee does not have a login account yet. Save the profile and send an invite first."
      );
    }

    const body = setWorkforceRolesSchema.parse(await request.json());
    const roleSlugs = await setUserWorkforceRoles(
      tenantId,
      employee.userId,
      body.roleSlugs as WorkforceRoleSlug[]
    );

    return jsonOk(serializeWorkforceRoles(roleSlugs));
  } catch (error) {
    return handleApiError(error);
  }
}
