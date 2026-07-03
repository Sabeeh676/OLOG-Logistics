import { ApiError } from "@/lib/api/errors";
import { ANNOUNCEMENT_POST_ROLES } from "@/lib/auth/communications-auth";
import type { UserRole } from "@/lib/auth/types";

export function isCommunicationsLeader(role: UserRole): boolean {
  return ANNOUNCEMENT_POST_ROLES.includes(role);
}

type ConversationPolicy = {
  membersLocked: boolean;
  adminOnlyPost: boolean;
  systemKey: string | null;
};

export function canPostToConversation(
  role: UserRole,
  conversation: ConversationPolicy
): boolean {
  if (!conversation.adminOnlyPost) {
    return true;
  }
  return isCommunicationsLeader(role);
}

export function canManageConversationMembers(
  role: UserRole,
  conversation: ConversationPolicy
): boolean {
  if (conversation.membersLocked || conversation.systemKey) {
    return isCommunicationsLeader(role);
  }
  return true;
}

export function assertCanPostToConversation(
  role: UserRole,
  conversation: ConversationPolicy
): void {
  if (!canPostToConversation(role, conversation)) {
    throw new ApiError(
      403,
      "Only administrators and supervisors can post in this channel."
    );
  }
}

export function assertCanManageConversationMembers(
  role: UserRole,
  conversation: ConversationPolicy
): void {
  if (!canManageConversationMembers(role, conversation)) {
    throw new ApiError(
      403,
      "Only administrators and supervisors can add or remove members in this group."
    );
  }
}
