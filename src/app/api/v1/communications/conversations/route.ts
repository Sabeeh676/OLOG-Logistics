import { handleApiError, ApiError } from "@/lib/api/errors";
import { jsonCreated, jsonOk } from "@/lib/api/response";
import { requireApiRoles, requireApiSession } from "@/lib/auth/api-auth";
import {
  COMMUNICATIONS_READ_ROLES,
  COMMUNICATIONS_WRITE_ROLES,
} from "@/lib/auth/communications-auth";
import { getOrCreateDirectConversation } from "@/lib/communications/direct-chat";
import {
  createGroupConversation,
  getOrCreateLocationConversation,
} from "@/lib/communications/group-chat";
import { resolveUserDisplayName } from "@/lib/communications/types";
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

function serializeConversationSummary(
  conversation: {
    id: string;
    type: "DIRECT" | "GROUP" | "LOCATION";
    name: string | null;
    updatedAt: Date;
    members: Array<{
      userId: string;
      user: {
        email: string;
        role: import("@/lib/auth/types").UserRole;
        employee?: {
          firstName: string;
          lastName: string;
          employeeCode: string;
        } | null;
      };
    }>;
    messages: Array<{ content: string; createdAt: Date }>;
    location?: { id: string; name: string } | null;
  },
  currentUserId: string
) {
  const others = conversation.members
    .filter((member) => member.userId !== currentUserId)
    .map((member) => resolveUserDisplayName(member.user));

  const last = conversation.messages[0];
  const displayName =
    conversation.type === "DIRECT"
      ? others.join(", ") || "Direct chat"
      : conversation.name ??
        (conversation.type === "LOCATION"
          ? conversation.location?.name
            ? `${conversation.location.name} Channel`
            : "Location channel"
          : "Group chat");

  return {
    id: conversation.id,
    type: conversation.type,
    name: conversation.name,
    displayName,
    locationId: conversation.location?.id ?? null,
    participantIds: conversation.members.map((member) => member.userId),
    participantNames: others,
    memberCount: conversation.members.length,
    lastMessage: last?.content ?? null,
    lastMessageAt: last?.createdAt.toISOString() ?? null,
    updatedAt: conversation.updatedAt.toISOString(),
  };
}

export async function GET() {
  try {
    await requireApiRoles(COMMUNICATIONS_READ_ROLES);
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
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

    return jsonOk(
      conversations.map((conversation) =>
        serializeConversationSummary(conversation, session.user.id)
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
    const raw = await request.json();

    const body = raw.kind
      ? createConversationSchema.parse(raw)
      : openDirectConversationSchema.parse(raw);

    let conversation;

    if (body.kind === "group") {
      conversation = await createGroupConversation(tenantId, session.user.id, {
        name: body.name,
        memberUserIds: body.memberUserIds,
      });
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
      serializeConversationSummary(conversation, session.user.id)
    );
  } catch (error) {
    return handleApiError(error);
  }
}
