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
    const { id: messageId } = await context.params;

    const message = await prisma.message.findFirst({
      where: { id: messageId, tenantId },
    });

    if (!message) {
      throw new ApiError(404, "Message not found");
    }

    const member = await prisma.conversationMember.findFirst({
      where: {
        tenantId,
        conversationId: message.conversationId,
        userId: session.user.id,
      },
    });

    if (!member) {
      throw new ApiError(403, "You are not a member of this conversation.");
    }

    const receipt = await prisma.messageReadReceipt.upsert({
      where: {
        tenantId_messageId_userId: {
          tenantId,
          messageId,
          userId: session.user.id,
        },
      },
      create: withTenant(tenantId, {
        messageId,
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
    const { id: messageId } = await context.params;

    const receipts = await prisma.messageReadReceipt.findMany({
      where: { tenantId, messageId },
    });

    return jsonOk(receipts);
  } catch (error) {
    return handleApiError(error);
  }
}
