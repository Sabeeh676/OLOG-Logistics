import { handleApiError } from "@/lib/api/errors";
import { requireLocationsReadAccess, requireLocationsWriteAccess } from "@/lib/security/api-access";
import { jsonCreated, jsonOk } from "@/lib/api/response";
import { serializeLocation } from "@/lib/locations/types";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { prisma, withPrismaRetry } from "@/lib/prisma";
import { resolveTenantId, withTenant } from "@/lib/tenant/context";
import { createLocationSchema } from "@/lib/validations/locations";

export async function GET() {
  try {
    await requireLocationsReadAccess();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const locations = await withPrismaRetry(() =>
      prisma.location.findMany({
        where: { tenantId },
        orderBy: [{ isActive: "desc" }, { name: "asc" }],
      })
    );

    return jsonOk(locations.map(serializeLocation));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireLocationsWriteAccess();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const body = createLocationSchema.parse(await request.json());

    const location = await withPrismaRetry(() =>
      prisma.location.create({
        data: withTenant(tenantId, {
          name: body.name,
          address: body.address,
          latitude: body.latitude ?? null,
          longitude: body.longitude ?? null,
          geofenceRadiusMeters: body.geofenceRadiusMeters ?? null,
          isActive: body.isActive ?? true,
        }),
      })
    );

    return jsonCreated(serializeLocation(location));
  } catch (error) {
    return handleApiError(error);
  }
}
