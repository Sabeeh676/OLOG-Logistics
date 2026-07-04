import { handleApiError, ApiError } from "@/lib/api/errors";
import { jsonCreated } from "@/lib/api/response";
import { requireApiSession } from "@/lib/auth/api-auth";
import { enrichSessionUser } from "@/lib/auth/dispatcher-auth";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolvePublicAppUrl } from "@/lib/http/public-origin";
import { createUserInvitation } from "@/lib/users/invitations";
import { sendEmployeeInviteEmail } from "@/lib/users/invite-email";
import { provisionUserForEmployee } from "@/lib/users/provision-user";
import { prisma } from "@/lib/prisma";
import { resolveTenantId } from "@/lib/tenant/context";
import { requirePermission } from "@/lib/security/require-permission";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  try {
    const session = await requireApiSession();
    const user = await enrichSessionUser(session.user);
    await requirePermission("employees.manage", user);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const { id } = await context.params;

    const employee = await prisma.employee.findFirst({
      where: { id, tenantId, isActive: true },
    });

    if (!employee) {
      throw new ApiError(404, "Employee not found");
    }

    const provisioned = await provisionUserForEmployee(tenantId, {
      id: employee.id,
      email: employee.email,
      role: employee.role,
      firstName: employee.firstName,
      lastName: employee.lastName,
    });

    const invite = await createUserInvitation(tenantId, provisioned.userId, {
      appBaseUrl: resolvePublicAppUrl(request),
    });

    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { name: true },
    });

    sendEmployeeInviteEmail({
      to: employee.email,
      employeeName: `${employee.firstName} ${employee.lastName}`.trim(),
      tenantName: tenant?.name ?? "Your company",
      activationUrl: invite.activationUrl,
      expiresAt: invite.expiresAt,
    });

    return jsonCreated({
      employeeId: employee.id,
      userId: provisioned.userId,
      activationUrl: invite.activationUrl,
      expiresAt: invite.expiresAt.toISOString(),
      message:
        "Activation link generated and emailed to the employee when SMTP is enabled.",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
