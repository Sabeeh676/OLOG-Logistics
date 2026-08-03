import { prisma } from "@/lib/prisma";

/** Unread chat messages for a user, grouped by conversation. */
export async function countUnreadMessagesByConversation(
  tenantId: string,
  userId: string,
  conversationIds: string[]
): Promise<Map<string, number>> {
  if (conversationIds.length === 0) {
    return new Map();
  }

  const rows = await prisma.message.groupBy({
    by: ["conversationId"],
    where: {
      tenantId,
      conversationId: { in: conversationIds },
      senderId: { not: userId },
      readReceipts: {
        none: {
          userId,
          readAt: { not: null },
        },
      },
    },
    _count: { _all: true },
  });

  return new Map(rows.map((row) => [row.conversationId, row._count._all]));
}

/** Total unread chat messages across conversations the user belongs to. */
export async function countUnreadMessagesForUser(
  tenantId: string,
  userId: string
): Promise<number> {
  const memberships = await prisma.conversationMember.findMany({
    where: { tenantId, userId },
    select: { conversationId: true },
  });

  const conversationIds = memberships.map((m) => m.conversationId);
  if (conversationIds.length === 0) {
    return 0;
  }

  return prisma.message.count({
    where: {
      tenantId,
      conversationId: { in: conversationIds },
      senderId: { not: userId },
      readReceipts: {
        none: {
          userId,
          readAt: { not: null },
        },
      },
    },
  });
}
