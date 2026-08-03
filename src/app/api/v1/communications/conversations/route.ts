import { handleApiError, ApiError } from "@/lib/api/errors";
import { jsonCreated, jsonOk } from "@/lib/api/response";
import { requireApiSession } from "@/lib/auth/api-auth";
import {
  requireCommunicationsReadAccess,
  requireCommunicationsWriteAccess,
} from "@/lib/security/communications-access";
import { getOrCreateDirectConversation } from "@/lib/communications/direct-chat";
import {
  createGroupConversation,
  getOrCreateLocationConversation,
} from "@/lib/communications/group-chat";
import { serializeConversationSummary } from "@/lib/communications/serialize-conversation";
import { ensureSystemCommunicationChannels } from "@/lib/communications/system-channels";
import { countUnreadMessagesByConversation } from "@/lib/communications/unread";
import { ensureCommunicationsSchema } from "@/lib/db/ensure-communications-schema";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { prisma } from "@/lib/prisma";
import { resolveTenantId } from "@/lib/tenant/context";
import {
  createConversationSchema,
  openDirectConversationSchema,
} from "@/lib/validations/communications";

const userInclude = {
  employee: {
    select: {
      firstName: true,
      lastName: true,
      employeeCode: true,
    },
  },
} as const;

export async function GET() {
  try {
    const session = await requireCommunicationsReadAccess();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    await ensureCommunicationsSchema();
    await ensureSystemCommunicationChannels(tenantId);

    const conversations = await prisma.conversation.findMany({
      where: {
        tenantId,
        isActive: true,
        members: { some: { userId: session.user.id } },
      },
      include: {
        members: {
          include: {
            user: { include: userInclude },
          },
        },
        messages: {
          orderBy: { createdAt: "desc" },
          take: 1,
          include: {
            sender: { include: userInclude },
          },
        },
        location: {
          select: { id: true, name: true },
        },
      },
      orderBy: { updatedAt: "desc" },
    });

    const unreadByConversation = await countUnreadMessagesByConversation(
      tenantId,
      session.user.id,
      conversations.map((conversation) => conversation.id)
    );

    return jsonOk(
      conversations.map((conversation) =>
        serializeConversationSummary(
          conversation,
          session.user.id,
          session.user.role,
          unreadByConversation.get(conversation.id) ?? 0
        )
      )
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireCommunicationsWriteAccess();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    await ensureCommunicationsSchema();
    const raw = await request.json();

    const body = raw.kind
      ? createConversationSchema.parse(raw)
      : openDirectConversationSchema.parse(raw);

    let conversation;

    if (body.kind === "group") {
      conversation = await createGroupConversation(
        tenantId,
        session.user.id,
        session.user.role,
        {
          name: body.name,
          memberUserIds: body.memberUserIds,
          membersLocked: body.membersLocked,
        }
      );
    } else if (body.kind === "location") {
      conversation = await getOrCreateLocationConversation(
        tenantId,
        session.user.id,
        body.locationId
      );
    } else {
      const targetUser = await prisma.user.findFirst({
        where: { id: body.targetUserId, tenantId, isActive: true },
      });

      if (!targetUser) {
        throw new ApiError(404, "Target user not found for this company.");
      }

      conversation = await getOrCreateDirectConversation(
        tenantId,
        session.user.id,
        body.targetUserId
      );
    }

    return jsonCreated(
      serializeConversationSummary(conversation, session.user.id, session.user.role)
    );
  } catch (error) {
    return handleApiError(error);
  }
}
