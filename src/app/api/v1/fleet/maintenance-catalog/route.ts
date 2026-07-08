import { handleApiError } from "@/lib/api/errors";
import { jsonCreated, jsonOk } from "@/lib/api/response";
import { ensureMaintenanceCatalogSeeded, listCatalogItems, serializeCatalogItem } from "@/lib/fleet/catalog";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { prisma } from "@/lib/prisma";
import { resolveTenantId, withTenant } from "@/lib/tenant/context";
import { requirePermission } from "@/lib/security/require-permission";
import { createCatalogItemSchema } from "@/lib/validations/fleet-maintenance";

export async function GET() {
  try {
    await requirePermission("vehicles.view");
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    await ensureMaintenanceCatalogSeeded(tenantId);

    const items = await listCatalogItems(tenantId);
    return jsonOk(items);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requirePermission("vehicles.manage");
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    await ensureMaintenanceCatalogSeeded(tenantId);

    const body = createCatalogItemSchema.parse(await request.json());
    const maxSort = await prisma.maintenanceCatalogItem.aggregate({
      where: { tenantId, category: body.category },
      _max: { sortOrder: true },
    });

    const item = await prisma.maintenanceCatalogItem.create({
      data: withTenant(tenantId, {
        category: body.category.trim(),
        name: body.name.trim(),
        sortOrder: body.sortOrder ?? (maxSort._max.sortOrder ?? 0) + 1,
        isActive: true,
      }),
    });

    return jsonCreated(serializeCatalogItem(item));
  } catch (error) {
    return handleApiError(error);
  }
}
