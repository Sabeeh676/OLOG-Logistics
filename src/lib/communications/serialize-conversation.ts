import type { UserRole } from "@/lib/auth/types";
import {
  canManageConversationMembers,
  canPostToConversation,
} from "@/lib/communications/permissions";
import { resolveUserDisplayName } from "@/lib/communications/types";

type ConversationRow = {
  id: string;
  type: "DIRECT" | "GROUP" | "LOCATION";
  name: string | null;
  systemKey: string | null;
  membersLocked: boolean;
  adminOnlyPost: boolean;
  updatedAt: Date;
  members: Array<{
    userId: string;
    accentColor?: string | null;
    user: {
      email: string;
      role: UserRole;
      employee?: {
        firstName: string;
        lastName: string;
        employeeCode: string;
      } | null;
    };
  }>;
  messages: Array<{ content: string; createdAt: Date }>;
  location?: { id: string; name: string } | null;
};

function resolveDisplayName(conversation: ConversationRow, currentUserId: string) {
  const others = conversation.members
    .filter((member) => member.userId !== currentUserId)
    .map((member) => resolveUserDisplayName(member.user));

  if (conversation.type === "DIRECT") {
    return others.join(", ") || "Direct chat";
  }

  if (conversation.name) {
    return conversation.name;
  }

  if (conversation.type === "LOCATION") {
    return conversation.location?.name
      ? `${conversation.location.name} Channel`
      : "Location channel";
  }

  return "Group chat";
}

export function serializeConversationSummary(
  conversation: ConversationRow,
  currentUserId: string,
  currentUserRole: UserRole,
  unreadCount = 0
) {
  const others = conversation.members
    .filter((member) => member.userId !== currentUserId)
    .map((member) => resolveUserDisplayName(member.user));

  const last = conversation.messages[0];
  const displayName = resolveDisplayName(conversation, currentUserId);
  const currentMember = conversation.members.find(
    (member) => member.userId === currentUserId
  );

  return {
    id: conversation.id,
    type: conversation.type,
    name: conversation.name,
    displayName,
    systemKey: conversation.systemKey,
    membersLocked: conversation.membersLocked,
    adminOnlyPost: conversation.adminOnlyPost,
    canManageMembers: canManageConversationMembers(currentUserRole, conversation),
    canPostMessage: canPostToConversation(currentUserRole, conversation),
    locationId: conversation.location?.id ?? null,
    participantIds: conversation.members.map((member) => member.userId),
    participantNames: others,
    memberCount: conversation.members.length,
    lastMessage: last?.content ?? null,
    lastMessageAt: last?.createdAt.toISOString() ?? null,
    updatedAt: conversation.updatedAt.toISOString(),
    accentColor: currentMember?.accentColor ?? null,
    unreadCount: Math.max(0, unreadCount),
  };
}

export function serializeConversationDetail(
  conversation: ConversationRow,
  currentUserId: string,
  currentUserRole: UserRole,
  unreadCount = 0
) {
  const summary = serializeConversationSummary(
    conversation,
    currentUserId,
    currentUserRole,
    unreadCount
  );

  return {
    ...summary,
    members: conversation.members.map((member) => ({
      userId: member.userId,
      name: resolveUserDisplayName(member.user),
      role: member.user.role,
      isMe: member.userId === currentUserId,
    })),
  };
}
