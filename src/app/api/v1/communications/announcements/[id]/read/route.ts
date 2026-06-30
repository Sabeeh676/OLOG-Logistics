import { handleApiError, ApiError } from "@/lib/api/errors";
import { jsonCreated, jsonOk } from "@/lib/api/response";
import { requireApiRoles, requireApiSession } from "@/lib/auth/api-auth";
import { COMMUNICATIONS_READ_ROLES } from "@/lib/auth/communications-auth";
import { prisma } from "@/lib/prisma";
import { resolveTenantId, withTenant } from "@/lib/tenant/context";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
type RouteContext = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: RouteContext) {
  try {
    await requireApiRoles(COMMUNICATIONS_READ_ROLES);
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const { id: announcementId } = await context.params;

    const announcement = await prisma.announcement.findFirst({
      where: { id: announcementId, tenantId },
    });

    if (!announcement) {
      throw new ApiError(404, "Announcement not found");
    }

    const receipt = await prisma.announcementReadReceipt.upsert({
      where: {
        tenantId_announcementId_userId: {
          tenantId,
          announcementId,
          userId: session.user.id,
        },
      },
      create: withTenant(tenantId, {
        announcementId,
        userId: session.user.id,
        deliveredAt: new Date(),
        readAt: new Date(),
      }),
      update: {
        readAt: new Date(),
      },
    });

    return jsonCreated(receipt);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    await requireApiRoles(COMMUNICATIONS_READ_ROLES);
    const tenantId = await resolveTenantId();
    const { id: announcementId } = await context.params;

    const receipts = await prisma.announcementReadReceipt.findMany({
      where: { tenantId, announcementId },
    });

    return jsonOk(receipts);
  } catch (error) {
    return handleApiError(error);
  }
}
