import { handleApiError, ApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { serializeCatalogItem } from "@/lib/fleet/catalog";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { prisma } from "@/lib/prisma";
import { resolveTenantId } from "@/lib/tenant/context";
import { requirePermission } from "@/lib/security/require-permission";
import { updateCatalogItemSchema } from "@/lib/validations/fleet-maintenance";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  try {
    await requirePermission("vehicles.manage");
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const { id } = await context.params;
    const body = updateCatalogItemSchema.parse(await request.json());

    const existing = await prisma.maintenanceCatalogItem.findFirst({
      where: { id, tenantId },
    });

    if (!existing) {
      throw new ApiError(404, "Catalog item not found.");
    }

    const item = await prisma.maintenanceCatalogItem.update({
      where: { id },
      data: {
        category: body.category?.trim(),
        name: body.name?.trim(),
        sortOrder: body.sortOrder,
        isActive: body.isActive,
      },
    });

    return jsonOk(serializeCatalogItem(item));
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

    const existing = await prisma.maintenanceCatalogItem.findFirst({
      where: { id, tenantId },
    });

    if (!existing) {
      throw new ApiError(404, "Catalog item not found.");
    }

    const inUse = await prisma.maintenanceProfileItem.count({
      where: { tenantId, catalogItemId: id },
    });

    if (inUse > 0) {
      const item = await prisma.maintenanceCatalogItem.update({
        where: { id },
        data: { isActive: false },
      });
      return jsonOk(serializeCatalogItem(item));
    }

    await prisma.maintenanceCatalogItem.delete({ where: { id } });
    return jsonOk({ id, deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
