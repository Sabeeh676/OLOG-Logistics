import type { UserRole } from "@/lib/auth/types";
import { ROLE_LABELS } from "@/lib/auth/types";
import { formatFullName } from "@/lib/employees/types";

export type ChatContactRecord = {
  userId: string | null;
  employeeId: string;
  name: string;
  email: string;
  role: UserRole;
  employeeCode: string;
  canMessage: boolean;
  conversationId: string | null;
};

export type ConversationRecord = {
  id: string;
  type: "DIRECT" | "GROUP" | "LOCATION";
  name: string | null;
  displayName: string;
  systemKey: string | null;
  membersLocked: boolean;
  adminOnlyPost: boolean;
  canManageMembers: boolean;
  canPostMessage: boolean;
  locationId: string | null;
  participantIds: string[];
  participantNames: string[];
  memberCount: number;
  lastMessage: string | null;
  lastMessageAt: string | null;
  updatedAt: string;
  accentColor: string | null;
  /** Unread messages for the current user in this conversation. */
  unreadCount: number;
};

export type ConversationMemberRecord = {
  userId: string;
  name: string;
  role: UserRole;
  isMe: boolean;
};

export type ConversationDetailRecord = ConversationRecord & {
  members: ConversationMemberRecord[];
};

export type MessageRecord = {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  content: string;
  createdAt: string;
  isMine: boolean;
  readByMe: boolean;
  readByOthersCount: number;
  recipientCount: number;
};

export type AnnouncementRecord = {
  id: string;
  title: string;
  content: string;
  scope: string;
  authorName: string;
  publishedAt: string;
  readByMe: boolean;
  commentCount: number;
  commentsEnabled: boolean;
};

export type AnnouncementCommentRecord = {
  id: string;
  announcementId: string;
  authorId: string;
  authorName: string;
  content: string;
  createdAt: string;
  isMine: boolean;
};

export function resolveUserDisplayName(user: {
  email: string;
  role: UserRole;
  employee?: {
    firstName: string;
    lastName: string;
    employeeCode: string;
  } | null;
}): string {
  if (user.employee) {
    return formatFullName(user.employee.firstName, user.employee.lastName);
  }

  const local = user.email.split("@")[0];
  return local ? local.replace(/[._]/g, " ") : ROLE_LABELS[user.role];
}

export function serializeMessage(
  message: {
    id: string;
    conversationId: string;
    senderId: string;
    content: string;
    createdAt: Date;
    sender: {
      email: string;
      role: UserRole;
      employee?: {
        firstName: string;
        lastName: string;
        employeeCode: string;
      } | null;
    };
    readReceipts?: Array<{ userId: string; readAt: Date | null }>;
  },
  currentUserId: string,
  recipientCount = 1
): MessageRecord {
  const myReceipt = message.readReceipts?.find((r) => r.userId === currentUserId);
  const readByOthersCount =
    message.readReceipts?.filter(
      (receipt) => receipt.userId !== message.senderId && Boolean(receipt.readAt)
    ).length ?? 0;

  return {
    id: message.id,
    conversationId: message.conversationId,
    senderId: message.senderId,
    senderName: resolveUserDisplayName(message.sender),
    content: message.content,
    createdAt: message.createdAt.toISOString(),
    isMine: message.senderId === currentUserId,
    readByMe: message.senderId === currentUserId || Boolean(myReceipt?.readAt),
    readByOthersCount,
    recipientCount,
  };
}

export function serializeAnnouncement(
  announcement: {
    id: string;
    title: string;
    content: string;
    scope: string;
    publishedAt: Date;
    author: {
      email: string;
      role: UserRole;
      employee?: {
        firstName: string;
        lastName: string;
        employeeCode: string;
      } | null;
    };
    readReceipts?: Array<{ userId: string; readAt: Date | null }>;
    _count?: { comments: number };
    commentsEnabled?: boolean;
  },
  currentUserId: string
): AnnouncementRecord {
  const myReceipt = announcement.readReceipts?.find((r) => r.userId === currentUserId);

  return {
    id: announcement.id,
    title: announcement.title,
    content: announcement.content,
    scope: announcement.scope,
    authorName: resolveUserDisplayName(announcement.author),
    publishedAt: announcement.publishedAt.toISOString(),
    readByMe: Boolean(myReceipt?.readAt),
    commentCount: announcement._count?.comments ?? 0,
    commentsEnabled: announcement.commentsEnabled ?? true,
  };
}
