import { ApiError } from "@/lib/api/errors";
import { prisma } from "@/lib/prisma";
import { withTenant } from "@/lib/tenant/context";

const userInclude = {
  employee: {
    select: {
      firstName: true,
      lastName: true,
      employeeCode: true,
    },
  },
} as const;

export async function findDirectConversation(
  tenantId: string,
  userIdA: string,
  userIdB: string
) {
  const conversations = await prisma.conversation.findMany({
    where: {
      tenantId,
      type: "DIRECT",
      members: {
        every: {
          userId: { in: [userIdA, userIdB] },
        },
      },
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
    },
  });

  return (
    conversations.find(
      (conversation) =>
        conversation.members.length === 2 &&
        conversation.members.some((member) => member.userId === userIdA) &&
        conversation.members.some((member) => member.userId === userIdB)
    ) ?? null
  );
}

export async function getOrCreateDirectConversation(
  tenantId: string,
  currentUserId: string,
  targetUserId: string
) {
  if (currentUserId === targetUserId) {
    throw new ApiError(400, "Cannot start a conversation with yourself.");
  }

  const existing = await findDirectConversation(tenantId, currentUserId, targetUserId);
  if (existing) return existing;

  return prisma.conversation.create({
    data: withTenant(tenantId, {
      type: "DIRECT",
      members: {
        create: [
          withTenant(tenantId, { userId: currentUserId }),
          withTenant(tenantId, { userId: targetUserId }),
        ],
      },
    }),
    include: {
      members: {
        include: {
          user: {
            include: userInclude,
          },
        },
      },
      messages: {
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
  });
}

export async function assertConversationMember(
  tenantId: string,
  conversationId: string,
  userId: string
): Promise<void> {
  const member = await prisma.conversationMember.findFirst({
    where: { tenantId, conversationId, userId },
  });

  if (!member) {
    throw new ApiError(403, "You are not a member of this conversation.");
  }
}
