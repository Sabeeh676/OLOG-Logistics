import { handleApiError, ApiError } from "@/lib/api/errors";
import { jsonCreated, jsonOk } from "@/lib/api/response";
import { requireApiRoles, requireApiSession } from "@/lib/auth/api-auth";
import {
  COMMUNICATIONS_READ_ROLES,
  COMMUNICATIONS_WRITE_ROLES,
} from "@/lib/auth/communications-auth";
import { assertConversationMember } from "@/lib/communications/direct-chat";
import { getConversationForTenant } from "@/lib/communications/group-chat";
import { assertCanPostToConversation } from "@/lib/communications/permissions";
import { serializeMessage, resolveUserDisplayName } from "@/lib/communications/types";
import { ensureCommunicationsSchema } from "@/lib/db/ensure-communications-schema";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { prisma } from "@/lib/prisma";
import { resolveTenantId, withTenant } from "@/lib/tenant/context";
import { createMessageSchema } from "@/lib/validations/communications";
import { notifyUserPush } from "@/lib/push/notify-user";

const senderInclude = {
  employee: {
    select: {
      firstName: true,
      lastName: true,
      employeeCode: true,
    },
  },
} as const;

export async function GET(request: Request) {
  try {
    await requireApiRoles(COMMUNICATIONS_READ_ROLES);
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const { searchParams } = new URL(request.url);
    const conversationId = searchParams.get("conversationId");

    if (!conversationId) {
      throw new ApiError(400, "conversationId query parameter is required.");
    }

    await assertConversationMember(tenantId, conversationId, session.user.id);

    const memberCount = await prisma.conversationMember.count({
      where: { tenantId, conversationId },
    });
    const recipientCount = Math.max(memberCount - 1, 0);

    const messages = await prisma.message.findMany({
      where: { tenantId, conversationId },
      include: {
        readReceipts: true,
        sender: { include: senderInclude },
      },
      orderBy: { createdAt: "asc" },
    });

    return jsonOk(
      messages.map((message) =>
        serializeMessage(message, session.user.id, recipientCount)
      )
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireApiRoles(COMMUNICATIONS_WRITE_ROLES);
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    await ensureCommunicationsSchema();
    const body = createMessageSchema.parse(await request.json());

    await assertConversationMember(tenantId, body.conversationId, session.user.id);
    const conversation = await getConversationForTenant(tenantId, body.conversationId);
    assertCanPostToConversation(session.user.role, conversation);

    const memberCount = await prisma.conversationMember.count({
      where: { tenantId, conversationId: body.conversationId },
    });
    const recipientCount = Math.max(memberCount - 1, 0);

    const message = await prisma.$transaction(async (tx) => {
      const created = await tx.message.create({
        data: withTenant(tenantId, {
          conversationId: body.conversationId,
          senderId: session.user.id,
          content: body.content.trim(),
        }),
        include: {
          readReceipts: true,
          sender: { include: senderInclude },
        },
      });

      await tx.conversation.update({
        where: { id: body.conversationId },
        data: { updatedAt: new Date() },
      });

      return created;
    });

    const members = await prisma.conversationMember.findMany({
      where: {
        tenantId,
        conversationId: body.conversationId,
        userId: { not: session.user.id },
      },
      select: { userId: true },
    });

    const senderName = resolveUserDisplayName(message.sender);
    const preview =
      body.content.trim().length > 120
        ? `${body.content.trim().slice(0, 119)}…`
        : body.content.trim();

    void Promise.all(
      members.map((member) =>
        notifyUserPush({
          tenantId,
          userId: member.userId,
          title: `Message from ${senderName}`,
          body: preview,
          data: {
            type: "message",
            conversationId: body.conversationId,
          },
        })
      )
    );

    return jsonCreated(serializeMessage(message, session.user.id, recipientCount));
  } catch (error) {
    return handleApiError(error);
  }
}
