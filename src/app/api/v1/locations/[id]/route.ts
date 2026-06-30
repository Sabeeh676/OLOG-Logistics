import { handleApiError, ApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiRoles } from "@/lib/auth/api-auth";
import {
  LOCATION_READ_ROLES,
  LOCATION_WRITE_ROLES,
} from "@/lib/auth/settings-auth";
import { serializeLocation } from "@/lib/locations/types";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { prisma, withPrismaRetry } from "@/lib/prisma";
import { resolveTenantId } from "@/lib/tenant/context";
import { updateLocationSchema } from "@/lib/validations/locations";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  try {
    await requireApiRoles(LOCATION_READ_ROLES);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const { id } = await context.params;

    const location = await prisma.location.findFirst({
      where: { id, tenantId },
    });

    if (!location) {
      throw new ApiError(404, "Location not found.");
    }

    return jsonOk(serializeLocation(location));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    await requireApiRoles(LOCATION_WRITE_ROLES);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const { id } = await context.params;
    const body = updateLocationSchema.parse(await request.json());

    const existing = await prisma.location.findFirst({
      where: { id, tenantId },
    });

    if (!existing) {
      throw new ApiError(404, "Location not found.");
    }

    const location = await withPrismaRetry(() =>
      prisma.location.update({
        where: { id },
        data: {
          name: body.name,
          address: body.address,
          latitude: body.latitude,
          longitude: body.longitude,
          geofenceRadiusMeters: body.geofenceRadiusMeters,
          isActive: body.isActive,
        },
      })
    );

    return jsonOk(serializeLocation(location));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    await requireApiRoles(LOCATION_WRITE_ROLES);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const { id } = await context.params;

    const existing = await prisma.location.findFirst({
      where: { id, tenantId },
    });

    if (!existing) {
      throw new ApiError(404, "Location not found.");
    }

    await withPrismaRetry(() =>
      prisma.location.update({
        where: { id },
        data: { isActive: false },
      })
    );

    return new Response(null, { status: 204 });
  } catch (error) {
    return handleApiError(error);
  }
}
