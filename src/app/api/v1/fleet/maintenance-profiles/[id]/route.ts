import { handleApiError, ApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { getMaintenanceProfile } from "@/lib/fleet/catalog";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { prisma } from "@/lib/prisma";
import { resolveTenantId, withTenant } from "@/lib/tenant/context";
import { requireAnyPermission, requirePermission } from "@/lib/security/require-permission";
import { updateMaintenanceProfileSchema } from "@/lib/validations/fleet-maintenance";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  try {
    await requireAnyPermission(["vehicles.view", "vehicles.manage"]);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const { id } = await context.params;

    const profile = await getMaintenanceProfile(tenantId, id);
    if (!profile) {
      throw new ApiError(404, "Maintenance profile not found.");
    }

    return jsonOk(profile);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    await requirePermission("vehicles.manage");
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const { id } = await context.params;
    const body = updateMaintenanceProfileSchema.parse(await request.json());

    const existing = await prisma.maintenanceProfile.findFirst({
      where: { id, tenantId },
    });

    if (!existing) {
      throw new ApiError(404, "Maintenance profile not found.");
    }

    if (body.items) {
      const catalogIds = [...new Set(body.items.map((item) => item.catalogItemId))];
      const catalogCount = await prisma.maintenanceCatalogItem.count({
        where: { tenantId, id: { in: catalogIds }, isActive: true },
      });

      if (catalogCount !== catalogIds.length) {
        throw new ApiError(400, "One or more catalog items are invalid or inactive.");
      }
    }

    await prisma.$transaction(async (tx) => {
      await tx.maintenanceProfile.update({
        where: { id },
        data: {
          name: body.name?.trim(),
          description: body.description === null ? null : body.description?.trim(),
          isActive: body.isActive,
        },
      });

      if (body.items) {
        await tx.maintenanceProfileItem.deleteMany({
          where: { tenantId, profileId: id },
        });

        await tx.maintenanceProfileItem.createMany({
          data: body.items.map((item) =>
            withTenant(tenantId, {
              profileId: id,
              catalogItemId: item.catalogItemId,
              intervalMiles: item.intervalMiles,
              alertLevel: item.alertLevel,
            })
          ),
        });
      }
    });

    const profile = await getMaintenanceProfile(tenantId, id);
    return jsonOk(profile);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    await requirePermission("vehicles.manage");
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const { id } = await context.params;

    const existing = await prisma.maintenanceProfile.findFirst({
      where: { id, tenantId },
      include: { _count: { select: { vehicles: true } } },
    });

    if (!existing) {
      throw new ApiError(404, "Maintenance profile not found.");
    }

    if (existing._count.vehicles > 0) {
      const profile = await prisma.maintenanceProfile.update({
        where: { id },
        data: { isActive: false },
      });
      return jsonOk({ id: profile.id, deactivated: true });
    }

    await prisma.$transaction(async (tx) => {
      await tx.maintenanceProfileItem.deleteMany({ where: { tenantId, profileId: id } });
      await tx.maintenanceProfile.delete({ where: { id } });
    });

    return jsonOk({ id, deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
