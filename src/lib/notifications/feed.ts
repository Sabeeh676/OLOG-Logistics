import type { UserRole } from "@/lib/auth/types";
import { resolveUserDisplayName } from "@/lib/communications/types";
import { countUnreadMessagesForUser } from "@/lib/communications/unread";
import type { NotificationItem, NotificationListResult } from "@/lib/notifications/types";
import { prisma } from "@/lib/prisma";

export const ANNOUNCEMENT_NOTIFICATION_PREFIX = "ann-";
export const MESSAGE_NOTIFICATION_PREFIX = "msg-";

const authorInclude = {
  employee: {
    select: {
      firstName: true,
      lastName: true,
      employeeCode: true,
    },
  },
} as const;

const senderInclude = authorInclude;

function truncate(text: string, max = 240): string {
  const trimmed = text.trim();
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, max - 1)}…`;
}

async function listInAppNotifications(
  tenantId: string,
  userId: string,
  role: UserRole
): Promise<NotificationItem[]> {
  const notifications = await prisma.notification.findMany({
    where: {
      tenantId,
      OR: [
        { audience: "TENANT" },
        { audience: "ROLE", recipientRole: role },
        { audience: "USER", recipientUserId: userId },
      ],
    },
    orderBy: { createdAt: "desc" },
    take: 25,
  });

  const reads = await prisma.notificationReadReceipt.findMany({
    where: {
      tenantId,
      userId,
      notificationId: { in: notifications.map((n) => n.id) },
    },
    select: { notificationId: true, readAt: true },
  });

  const readById = new Map(reads.map((r) => [r.notificationId, r.readAt]));

  return notifications.map((n) => ({
    id: n.id,
    title: n.title,
    message: n.message,
    href: n.href,
    category: null,
    senderName: null,
    createdAt: n.createdAt.toISOString(),
    readAt: readById.get(n.id)?.toISOString() ?? null,
  }));
}

async function listUnreadAnnouncementNotifications(
  tenantId: string,
  userId: string
): Promise<NotificationItem[]> {
  const now = new Date();

  const announcements = await prisma.announcement.findMany({
    where: {
      tenantId,
      authorId: { not: userId },
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      readReceipts: {
        none: {
          userId,
          readAt: { not: null },
        },
      },
    },
    include: {
      author: { include: authorInclude },
    },
    orderBy: { publishedAt: "desc" },
    take: 15,
  });

  return announcements.map((announcement) => {
    const authorName = resolveUserDisplayName(announcement.author);
    return {
      id: `${ANNOUNCEMENT_NOTIFICATION_PREFIX}${announcement.id}`,
      title: "Company announcement",
      message: `${authorName} posted "${announcement.title}": ${truncate(announcement.content)}`,
      href: "/dashboard/communications?tab=announcements",
      category: "ANNOUNCEMENT",
      senderName: authorName,
      createdAt: announcement.publishedAt.toISOString(),
      readAt: null,
    };
  });
}

async function listUnreadMessageNotifications(
  tenantId: string,
  userId: string
): Promise<NotificationItem[]> {
  const memberships = await prisma.conversationMember.findMany({
    where: { tenantId, userId },
    select: { conversationId: true },
  });

  const conversationIds = memberships.map((m) => m.conversationId);
  if (conversationIds.length === 0) return [];

  const messages = await prisma.message.findMany({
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
    include: {
      sender: { include: senderInclude },
    },
    orderBy: { createdAt: "desc" },
    take: 20,
  });

  return messages.map((message) => {
    const senderName = resolveUserDisplayName(message.sender);
    return {
      id: `${MESSAGE_NOTIFICATION_PREFIX}${message.id}`,
      title: "New message",
      message: `${senderName}: ${truncate(message.content, 280)}`,
      href: `/dashboard/communications?tab=chat&conversationId=${message.conversationId}`,
      category: "MESSAGE",
      senderName,
      createdAt: message.createdAt.toISOString(),
      readAt: null,
    };
  });
}

export async function getUnifiedNotificationFeed(input: {
  tenantId: string;
  userId: string;
  role: UserRole;
}): Promise<NotificationListResult> {
  const [inApp, announcements, messages, messageUnreadCount] = await Promise.all([
    listInAppNotifications(input.tenantId, input.userId, input.role),
    listUnreadAnnouncementNotifications(input.tenantId, input.userId),
    listUnreadMessageNotifications(input.tenantId, input.userId),
    countUnreadMessagesForUser(input.tenantId, input.userId),
  ]);

  const notifications = [...inApp, ...announcements, ...messages]
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    )
    .slice(0, 40);

  const inAppUnread = inApp.reduce(
    (count, item) => count + (item.readAt ? 0 : 1),
    0
  );
  const announcementUnreadCount = announcements.length;
  const unreadCount =
    inAppUnread + announcementUnreadCount + messageUnreadCount;

  return {
    unreadCount,
    messageUnreadCount,
    announcementUnreadCount,
    notifications,
  };
}

export function parseCompositeNotificationId(id: string):
  | { type: "announcement"; entityId: string }
  | { type: "message"; entityId: string }
  | { type: "inapp" } {
  if (id.startsWith(ANNOUNCEMENT_NOTIFICATION_PREFIX)) {
    return {
      type: "announcement",
      entityId: id.slice(ANNOUNCEMENT_NOTIFICATION_PREFIX.length),
    };
  }
  if (id.startsWith(MESSAGE_NOTIFICATION_PREFIX)) {
    return {
      type: "message",
      entityId: id.slice(MESSAGE_NOTIFICATION_PREFIX.length),
    };
  }
  return { type: "inapp" };
}

export async function markCompositeNotificationRead(input: {
  tenantId: string;
  userId: string;
  role: UserRole;
  notificationId: string;
}): Promise<void> {
  const parsed = parseCompositeNotificationId(input.notificationId);

  if (parsed.type === "announcement") {
    await prisma.announcementReadReceipt.upsert({
      where: {
        tenantId_announcementId_userId: {
          tenantId: input.tenantId,
          announcementId: parsed.entityId,
          userId: input.userId,
        },
      },
      create: {
        tenantId: input.tenantId,
        announcementId: parsed.entityId,
        userId: input.userId,
        deliveredAt: new Date(),
        readAt: new Date(),
      },
      update: { readAt: new Date() },
    });
    return;
  }

  if (parsed.type === "message") {
    const message = await prisma.message.findFirst({
      where: { id: parsed.entityId, tenantId: input.tenantId },
      select: { conversationId: true },
    });

    if (!message) return;

    const member = await prisma.conversationMember.findFirst({
      where: {
        tenantId: input.tenantId,
        conversationId: message.conversationId,
        userId: input.userId,
      },
    });

    if (!member) return;

    await prisma.messageReadReceipt.upsert({
      where: {
        tenantId_messageId_userId: {
          tenantId: input.tenantId,
          messageId: parsed.entityId,
          userId: input.userId,
        },
      },
      create: {
        tenantId: input.tenantId,
        messageId: parsed.entityId,
        userId: input.userId,
        deliveredAt: new Date(),
        readAt: new Date(),
      },
      update: { readAt: new Date() },
    });
    return;
  }

  const notification = await prisma.notification.findFirst({
    where: { id: input.notificationId, tenantId: input.tenantId },
    select: {
      id: true,
      audience: true,
      recipientRole: true,
      recipientUserId: true,
    },
  });

  if (!notification) return;

  const allowed =
    notification.audience === "TENANT" ||
    (notification.audience === "ROLE" &&
      notification.recipientRole === input.role) ||
    (notification.audience === "USER" &&
      notification.recipientUserId === input.userId);

  if (!allowed) return;

  await prisma.notificationReadReceipt.upsert({
    where: {
      notificationId_userId: {
        notificationId: input.notificationId,
        userId: input.userId,
      },
    },
    create: {
      tenantId: input.tenantId,
      notificationId: input.notificationId,
      userId: input.userId,
    },
    update: { readAt: new Date() },
  });
}

export async function markAllCompositeNotificationsRead(input: {
  tenantId: string;
  userId: string;
  role: UserRole;
}): Promise<number> {
  const feed = await getUnifiedNotificationFeed(input);
  const unread = feed.notifications.filter((item) => !item.readAt);

  await Promise.all(
    unread.map((item) =>
      markCompositeNotificationRead({
        tenantId: input.tenantId,
        userId: input.userId,
        role: input.role,
        notificationId: item.id,
      })
    )
  );

  return unread.length;
}
