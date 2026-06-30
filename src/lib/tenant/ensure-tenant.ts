import { ApiError } from "@/lib/api/errors";
import { MOCK_TENANTS } from "@/lib/auth/constants";
import { isProductionDeploy } from "@/lib/env/production";
import { prisma, withPrismaRetry } from "@/lib/prisma";
import { ensureTenantSettings } from "@/lib/tenant-settings/service";

/**
 * Guarantees a tenant row exists before writing tenant-scoped records.
 * In production, tenants must already exist (provisioned via /admin/tenants).
 * Development may auto-create fixture tenants for local seed workflows.
 */
export async function ensureTenantExists(tenantId: string): Promise<void> {
  await withPrismaRetry(async () => {
    const existing = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true },
    });

    if (existing) {
      if (!isProductionDeploy()) {
        const mock = MOCK_TENANTS.find((tenant) => tenant.id === tenantId);
        if (mock) {
          await prisma.tenant.update({
            where: { id: tenantId },
            data: { name: mock.name, slug: mock.slug },
          });
        }
      }
      return;
    }

    if (isProductionDeploy()) {
      throw new ApiError(404, "Tenant not found.");
    }

    const mock = MOCK_TENANTS.find((tenant) => tenant.id === tenantId);
    const name = mock?.name ?? "OLOG Workspace";
    const slug = mock?.slug ?? `tenant-${tenantId.slice(0, 8)}`;

    try {
      await prisma.tenant.create({
        data: {
          id: tenantId,
          name,
          slug,
          isActive: true,
        },
      });
    } catch (error) {
      const code =
        error && typeof error === "object" && "code" in error
          ? String((error as { code: unknown }).code)
          : "";

      if (code === "P2002") {
        const byId = await prisma.tenant.findUnique({ where: { id: tenantId } });
        if (byId) return;
      }

      throw error;
    }
  });

  await ensureTenantSettings(tenantId);
}

/** Seeds all mock demo tenants from auth constants. */
export async function ensureMockTenantsSeeded(): Promise<void> {
  for (const tenant of MOCK_TENANTS) {
    await ensureTenantExists(tenant.id);
  }
}
