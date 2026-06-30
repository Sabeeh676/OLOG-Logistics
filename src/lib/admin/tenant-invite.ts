import { ApiError } from "@/lib/api/errors";
import { prisma } from "@/lib/prisma";
import { createUserInvitation } from "@/lib/users/invitations";
import { sendTenantAdminOnboardingEmail } from "@/lib/users/onboarding-email";

const PLATFORM_TENANT_SLUG = "olog-platform";

export type ResendTenantAdminInviteResult = {
  tenantId: string;
  tenantName: string;
  adminEmail: string;
  activationUrl: string;
  expiresAt: string;
};

/** Issues a fresh company-admin activation link for a provisioned tenant. */
export async function resendTenantAdminInvite(
  tenantId: string,
  options?: { appBaseUrl?: string }
): Promise<ResendTenantAdminInviteResult> {
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { id: true, name: true, slug: true, isActive: true },
  });

  if (!tenant) {
    throw new ApiError(404, "Tenant not found.");
  }

  if (tenant.slug === PLATFORM_TENANT_SLUG) {
    throw new ApiError(
      400,
      "The platform tenant does not use company-admin invites. Bootstrap the system administrator instead."
    );
  }

  if (!tenant.isActive) {
    throw new ApiError(400, "Activate this tenant before resending the admin invite.");
  }

  const adminUser = await prisma.user.findFirst({
    where: { tenantId, role: "COMPANY_ADMIN", isActive: true },
    include: {
      employee: {
        select: { firstName: true, lastName: true },
      },
    },
  });

  if (!adminUser) {
    throw new ApiError(404, "No company administrator account found for this tenant.");
  }

  if (adminUser.passwordHash) {
    throw new ApiError(
      400,
      `Company admin ${adminUser.email} has already activated. Sign in at /login instead.`
    );
  }

  const invite = await createUserInvitation(tenant.id, adminUser.id, options);
  const adminName = adminUser.employee
    ? `${adminUser.employee.firstName} ${adminUser.employee.lastName}`.trim()
    : adminUser.email;

  sendTenantAdminOnboardingEmail({
    to: adminUser.email,
    tenantName: tenant.name,
    adminName,
    activationUrl: invite.activationUrl,
    expiresAt: invite.expiresAt,
  });

  return {
    tenantId: tenant.id,
    tenantName: tenant.name,
    adminEmail: adminUser.email,
    activationUrl: invite.activationUrl,
    expiresAt: invite.expiresAt.toISOString(),
  };
}
