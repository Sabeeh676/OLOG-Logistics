import { handleApiError, ApiError } from "@/lib/api/errors";
import { jsonCreated, jsonOk } from "@/lib/api/response";
import {
  getMaintenanceProfile,
  listMaintenanceProfiles,
} from "@/lib/fleet/catalog";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { prisma } from "@/lib/prisma";
import { resolveTenantId, withTenant } from "@/lib/tenant/context";
import { requireAnyPermission, requirePermission } from "@/lib/security/require-permission";
import { createMaintenanceProfileSchema } from "@/lib/validations/fleet-maintenance";

export async function GET() {
  try {
    await requireAnyPermission(["vehicles.view", "vehicles.manage"]);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const profiles = await listMaintenanceProfiles(tenantId);
    return jsonOk(profiles);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requirePermission("vehicles.manage");
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const body = createMaintenanceProfileSchema.parse(await request.json());

    const catalogIds = [...new Set(body.items.map((item) => item.catalogItemId))];
    const catalogCount = await prisma.maintenanceCatalogItem.count({
      where: { tenantId, id: { in: catalogIds }, isActive: true },
    });

    if (catalogCount !== catalogIds.length) {
      throw new ApiError(400, "One or more catalog items are invalid or inactive.");
    }

    const profile = await prisma.$transaction(async (tx) => {
      const created = await tx.maintenanceProfile.create({
        data: withTenant(tenantId, {
          name: body.name.trim(),
          description: body.description?.trim() || null,
          isActive: true,
        }),
      });

      await tx.maintenanceProfileItem.createMany({
        data: body.items.map((item) =>
          withTenant(tenantId, {
            profileId: created.id,
            catalogItemId: item.catalogItemId,
            intervalMiles: item.intervalMiles,
            alertLevel: item.alertLevel,
          })
        ),
      });

      return created;
    });

    const serialized = await getMaintenanceProfile(tenantId, profile.id);
    return jsonCreated(serialized);
  } catch (error) {
    return handleApiError(error);
  }
}
