import { ApiError } from "@/lib/api/errors";
import { ensureLeaveBalances } from "@/lib/leave/balances";
import { prisma } from "@/lib/prisma";
import { slugifyTenantName } from "@/lib/tenant/slug";
import { withTenant } from "@/lib/tenant/context";
import { createUserInvitation } from "@/lib/users/invitations";
import { sendTenantAdminOnboardingEmail } from "@/lib/users/onboarding-email";
import { allocateNextEmployeeCode } from "@/lib/employees/codes";

export type AdminTenantRecord = {
  id: string;
  name: string;
  slug: string;
  isActive: boolean;
  createdAt: string;
  employeeCount: number;
  adminEmail: string | null;
  adminActivated: boolean;
};

function serializeAdminTenant(tenant: {
  id: string;
  name: string;
  slug: string;
  isActive: boolean;
  createdAt: Date;
  _count: { employees: number };
  users?: Array<{ email: string; passwordHash: string | null }>;
}): AdminTenantRecord {
  const admin = tenant.users?.[0];
  return {
    id: tenant.id,
    name: tenant.name,
    slug: tenant.slug,
    isActive: tenant.isActive,
    createdAt: tenant.createdAt.toISOString(),
    employeeCount: tenant._count.employees,
    adminEmail: admin?.email ?? null,
    adminActivated: Boolean(admin?.passwordHash),
  };
}

export async function listTenantsForSystemAdmin(): Promise<AdminTenantRecord[]> {
  const tenants = await prisma.tenant.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      _count: {
        select: { employees: true },
      },
      users: {
        where: { role: "COMPANY_ADMIN", isActive: true },
        take: 1,
        select: { email: true, passwordHash: true },
      },
    },
  });

  return tenants.map((tenant) => serializeAdminTenant(tenant));
}

export async function setTenantActiveStatus(
  tenantId: string,
  isActive: boolean
): Promise<AdminTenantRecord> {
  const tenant = await prisma.tenant.update({
    where: { id: tenantId },
    data: { isActive },
    include: {
      _count: {
        select: { employees: true },
      },
      users: {
        where: { role: "COMPANY_ADMIN", isActive: true },
        take: 1,
        select: { email: true, passwordHash: true },
      },
    },
  });

  return serializeAdminTenant(tenant);
}

export type ProvisionTenantInput = {
  name: string;
  slug?: string;
  adminEmail: string;
  adminFirstName: string;
  adminLastName: string;
};

export type ProvisionTenantResult = {
  tenant: AdminTenantRecord;
  adminUserId: string;
  adminEmployeeId: string;
  activationUrl: string;
  inviteExpiresAt: string;
  emailSent: boolean;
};

async function resolveUniqueSlug(preferred: string): Promise<string> {
  const base = slugifyTenantName(preferred);
  let candidate = base;
  let suffix = 0;

  while (await prisma.tenant.findUnique({ where: { slug: candidate } })) {
    suffix += 1;
    candidate = `${base}-${suffix}`;
  }

  return candidate;
}

export async function provisionTenant(
  input: ProvisionTenantInput,
  options?: { appBaseUrl?: string }
): Promise<ProvisionTenantResult> {
  const name = input.name.trim();
  const adminEmail = input.adminEmail.trim().toLowerCase();
  const adminFirstName = input.adminFirstName.trim();
  const adminLastName = input.adminLastName.trim();
  const slug = await resolveUniqueSlug(input.slug?.trim() || name);

  const existingUser = await prisma.user.findFirst({
    where: { email: { equals: adminEmail, mode: "insensitive" } },
    select: { id: true },
  });

  if (existingUser) {
    throw new ApiError(
      409,
      "An account with this email already exists on the platform."
    );
  }

  const { tenant, adminUserId, adminEmployeeId } = await prisma.$transaction(
    async (tx) => {
      const createdTenant = await tx.tenant.create({
        data: {
          name,
          slug,
          isActive: true,
        },
      });

      await tx.tenantSetting.create({
        data: withTenant(createdTenant.id, {
          clockInRadius: 150,
          allowMobileClockIn: true,
          blockOutOfBounds: false,
          liveGpsEnabled: true,
          holidayPayMultiplier: 1.5,
        }),
      });

      const employee = await tx.employee.create({
        data: withTenant(createdTenant.id, {
          employeeCode: await allocateNextEmployeeCode(createdTenant.id, tx),
          firstName: adminFirstName,
          lastName: adminLastName,
          email: adminEmail,
          role: "COMPANY_ADMIN",
          isActive: true,
        }),
      });

      const user = await tx.user.create({
        data: {
          tenantId: createdTenant.id,
          email: adminEmail,
          role: "COMPANY_ADMIN",
          passwordHash: null,
          isActive: true,
        },
      });

      await tx.employee.update({
        where: { id: employee.id },
        data: { userId: user.id },
      });

      return {
        tenant: createdTenant,
        adminUserId: user.id,
        adminEmployeeId: employee.id,
      };
    }
  );

  await ensureLeaveBalances(tenant.id, adminEmployeeId);

  const { ensureDefaultOnboardingRequirements, syncEmployeeOnboardingItems } =
    await import("@/lib/hr/onboarding");
  await ensureDefaultOnboardingRequirements(tenant.id);
  await syncEmployeeOnboardingItems(tenant.id, adminEmployeeId);

  const invite = await createUserInvitation(tenant.id, adminUserId, options);

  sendTenantAdminOnboardingEmail({
    to: adminEmail,
    tenantName: tenant.name,
    adminName: `${adminFirstName} ${adminLastName}`.trim(),
    activationUrl: invite.activationUrl,
    expiresAt: invite.expiresAt,
  });

  return {
    tenant: serializeAdminTenant({
      ...tenant,
      _count: { employees: 1 },
      users: [{ email: adminEmail, passwordHash: null }],
    }),
    adminUserId,
    adminEmployeeId,
    activationUrl: invite.activationUrl,
    inviteExpiresAt: invite.expiresAt.toISOString(),
    emailSent: true,
  };
}

export async function getTenantForSystemAdmin(
  tenantId: string
): Promise<AdminTenantRecord> {
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    include: {
      _count: {
        select: { employees: true },
      },
      users: {
        where: { role: "COMPANY_ADMIN", isActive: true },
        take: 1,
        select: { email: true, passwordHash: true },
      },
    },
  });

  if (!tenant) {
    throw new ApiError(404, "Tenant not found.");
  }

  return serializeAdminTenant(tenant);
}
