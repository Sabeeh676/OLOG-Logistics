import { prisma } from "@/lib/prisma";
import { withTenant } from "@/lib/tenant/context";
import { conversationInclude } from "@/lib/communications/group-chat";

export const SYSTEM_CHANNEL_KEYS = {
  ADMIN_BROADCAST: "ADMIN_BROADCAST",
  SHIFT_SWAP: "SHIFT_SWAP",
} as const;

export type SystemChannelKey =
  (typeof SYSTEM_CHANNEL_KEYS)[keyof typeof SYSTEM_CHANNEL_KEYS];

const SYSTEM_CHANNEL_DEFAULTS: Record<
  SystemChannelKey,
  {
    name: string;
    adminOnlyPost: boolean;
    membersLocked: boolean;
  }
> = {
  [SYSTEM_CHANNEL_KEYS.ADMIN_BROADCAST]: {
    name: "Company Announcements",
    adminOnlyPost: true,
    membersLocked: true,
  },
  [SYSTEM_CHANNEL_KEYS.SHIFT_SWAP]: {
    name: "Shift Swap Chat",
    adminOnlyPost: false,
    membersLocked: true,
  },
};

async function listActiveTenantUserIds(tenantId: string): Promise<string[]> {
  const users = await prisma.user.findMany({
    where: { tenantId, isActive: true },
    select: { id: true },
  });
  return users.map((row) => row.id);
}

async function syncConversationMembers(
  tenantId: string,
  conversationId: string,
  userIds: string[]
): Promise<void> {
  const uniqueIds = [...new Set(userIds)];
  const existing = await prisma.conversationMember.findMany({
    where: { tenantId, conversationId },
    select: { userId: true },
  });
  const existingSet = new Set(existing.map((row) => row.userId));
  const toAdd = uniqueIds.filter((id) => !existingSet.has(id));

  if (toAdd.length === 0) {
    return;
  }

  await prisma.conversationMember.createMany({
    data: toAdd.map((userId) =>
      withTenant(tenantId, {
        conversationId,
        userId,
      })
    ),
    skipDuplicates: true,
  });
}

async function ensureSystemChannel(
  tenantId: string,
  systemKey: SystemChannelKey
): Promise<void> {
  const defaults = SYSTEM_CHANNEL_DEFAULTS[systemKey];
  const allUserIds = await listActiveTenantUserIds(tenantId);

  let conversation = await prisma.conversation.findFirst({
    where: { tenantId, systemKey, isActive: true },
    select: { id: true },
  });

  if (!conversation) {
    const created = await prisma.conversation.create({
      data: withTenant(tenantId, {
        type: "GROUP",
        name: defaults.name,
        systemKey,
        adminOnlyPost: defaults.adminOnlyPost,
        membersLocked: defaults.membersLocked,
        members: {
          create: allUserIds.map((userId) => withTenant(tenantId, { userId })),
        },
      }),
      include: conversationInclude,
    });
    conversation = { id: created.id };
    return;
  }

  await prisma.conversation.update({
    where: { id: conversation.id },
    data: {
      name: defaults.name,
      adminOnlyPost: defaults.adminOnlyPost,
      membersLocked: defaults.membersLocked,
    },
  });

  await syncConversationMembers(tenantId, conversation.id, allUserIds);
}

/** Creates admin broadcast + shift swap channels and keeps membership in sync. */
export async function ensureSystemCommunicationChannels(
  tenantId: string
): Promise<void> {
  await ensureSystemChannel(tenantId, SYSTEM_CHANNEL_KEYS.ADMIN_BROADCAST);
  await ensureSystemChannel(tenantId, SYSTEM_CHANNEL_KEYS.SHIFT_SWAP);
}
