import { ApiError } from "@/lib/api/errors";
import {
  assertCanManageConversationMembers,
  canManageConversationMembers,
  isCommunicationsLeader,
} from "@/lib/communications/permissions";
import { prisma } from "@/lib/prisma";
import { withTenant } from "@/lib/tenant/context";
import type { UserRole } from "@/lib/auth/types";

const userInclude = {
  employee: {
    select: {
      firstName: true,
      lastName: true,
      employeeCode: true,
    },
  },
} as const;

export const conversationInclude = {
  members: {
    include: {
      user: { include: userInclude },
    },
  },
  messages: {
    orderBy: { createdAt: "desc" as const },
    take: 1,
    include: {
      sender: { include: userInclude },
    },
  },
  location: {
    select: { id: true, name: true },
  },
} as const;

async function uniqueUserIds(userIds: string[]): Promise<string[]> {
  return [...new Set(userIds)];
}

export async function createGroupConversation(
  tenantId: string,
  creatorUserId: string,
  creatorRole: UserRole,
  input: {
    name: string;
    memberUserIds: string[];
    membersLocked?: boolean;
  }
) {
  if (input.membersLocked && !isCommunicationsLeader(creatorRole)) {
    throw new ApiError(
      403,
      "Only administrators and supervisors can create locked groups."
    );
  }

  const memberIds = await uniqueUserIds([creatorUserId, ...input.memberUserIds]);

  if (memberIds.length < 2) {
    throw new ApiError(400, "A group chat requires at least two members.");
  }

  const users = await prisma.user.findMany({
    where: { tenantId, isActive: true, id: { in: memberIds } },
    select: { id: true },
  });

  if (users.length !== memberIds.length) {
    throw new ApiError(400, "One or more group members were not found.");
  }

  return prisma.conversation.create({
    data: withTenant(tenantId, {
      type: "GROUP",
      name: input.name.trim(),
      membersLocked: input.membersLocked ?? false,
      members: {
        create: memberIds.map((userId) => withTenant(tenantId, { userId })),
      },
    }),
    include: conversationInclude,
  });
}

export async function getConversationForTenant(
  tenantId: string,
  conversationId: string
) {
  const conversation = await prisma.conversation.findFirst({
    where: { id: conversationId, tenantId, isActive: true },
    include: conversationInclude,
  });

  if (!conversation) {
    throw new ApiError(404, "Conversation not found.");
  }

  return conversation;
}

export async function addConversationMembers(
  tenantId: string,
  conversationId: string,
  actorRole: UserRole,
  memberUserIds: string[]
): Promise<void> {
  const conversation = await getConversationForTenant(tenantId, conversationId);

  if (conversation.type === "DIRECT") {
    throw new ApiError(400, "Cannot add members to a direct message.");
  }

  assertCanManageConversationMembers(actorRole, conversation);

  const uniqueIds = await uniqueUserIds(memberUserIds);
  if (uniqueIds.length === 0) {
    throw new ApiError(400, "Select at least one member to add.");
  }

  const users = await prisma.user.findMany({
    where: { tenantId, isActive: true, id: { in: uniqueIds } },
    select: { id: true },
  });

  if (users.length !== uniqueIds.length) {
    throw new ApiError(400, "One or more members were not found.");
  }

  await prisma.conversationMember.createMany({
    data: uniqueIds.map((userId) =>
      withTenant(tenantId, {
        conversationId,
        userId,
      })
    ),
    skipDuplicates: true,
  });

  await prisma.conversation.update({
    where: { id: conversationId },
    data: { updatedAt: new Date() },
  });
}

export async function removeConversationMember(
  tenantId: string,
  conversationId: string,
  actorUserId: string,
  actorRole: UserRole,
  targetUserId: string
): Promise<void> {
  const conversation = await getConversationForTenant(tenantId, conversationId);

  if (conversation.type === "DIRECT") {
    throw new ApiError(400, "Cannot remove members from a direct message.");
  }

  if (targetUserId === actorUserId) {
    if (conversation.systemKey && !canManageConversationMembers(actorRole, conversation)) {
      throw new ApiError(403, "You cannot leave this company channel.");
    }
  } else {
    assertCanManageConversationMembers(actorRole, conversation);
  }

  const memberCount = conversation.members.length;
  if (memberCount <= 2) {
    throw new ApiError(400, "A group chat must keep at least two members.");
  }

  const deleted = await prisma.conversationMember.deleteMany({
    where: {
      tenantId,
      conversationId,
      userId: targetUserId,
    },
  });

  if (deleted.count === 0) {
    throw new ApiError(404, "Member not found in this conversation.");
  }

  await prisma.conversation.update({
    where: { id: conversationId },
    data: { updatedAt: new Date() },
  });
}

export async function getOrCreateLocationConversation(
  tenantId: string,
  currentUserId: string,
  locationId: string
) {
  const location = await prisma.location.findFirst({
    where: { id: locationId, tenantId, isActive: true },
  });

  if (!location) {
    throw new ApiError(404, "Location not found for this company.");
  }

  let conversation = await prisma.conversation.findFirst({
    where: {
      tenantId,
      type: "LOCATION",
      locationId,
      isActive: true,
    },
    include: conversationInclude,
  });

  if (!conversation) {
    const windowStart = new Date();
    windowStart.setDate(windowStart.getDate() - 90);
    const windowEnd = new Date();
    windowEnd.setDate(windowEnd.getDate() + 90);

    const shiftsAtLocation = await prisma.shift.findMany({
      where: {
        tenantId,
        locationId,
        employeeId: { not: null },
        startTime: { gte: windowStart, lte: windowEnd },
      },
      select: {
        employee: {
          select: { userId: true },
        },
      },
    });

    const leaders = await prisma.user.findMany({
      where: {
        tenantId,
        isActive: true,
        role: { in: ["COMPANY_ADMIN", "SUPERVISOR"] },
      },
      select: { id: true },
    });

    const memberIds = await uniqueUserIds([
      currentUserId,
      ...shiftsAtLocation
        .map((row) => row.employee?.userId)
        .filter((id): id is string => Boolean(id)),
      ...leaders.map((row) => row.id),
    ]);

    conversation = await prisma.conversation.create({
      data: withTenant(tenantId, {
        type: "LOCATION",
        name: `${location.name} Channel`,
        locationId,
        members: {
          create: memberIds.map((userId) => withTenant(tenantId, { userId })),
        },
      }),
      include: conversationInclude,
    });
  } else {
    const existingMember = conversation.members.some(
      (member) => member.userId === currentUserId
    );

    if (!existingMember) {
      await prisma.conversationMember.create({
        data: withTenant(tenantId, {
          conversationId: conversation.id,
          userId: currentUserId,
        }),
      });

      conversation = await prisma.conversation.findFirstOrThrow({
        where: { id: conversation.id, tenantId },
        include: conversationInclude,
      });
    }
  }

  return conversation;
}

export async function syncLocationConversationMembers(
  tenantId: string,
  locationId: string
): Promise<void> {
  const conversation = await prisma.conversation.findFirst({
    where: { tenantId, type: "LOCATION", locationId, isActive: true },
  });

  if (!conversation) return;

  const windowStart = new Date();
  windowStart.setDate(windowStart.getDate() - 90);
  const windowEnd = new Date();
  windowEnd.setDate(windowEnd.getDate() + 90);

  const shiftsAtLocation = await prisma.shift.findMany({
    where: {
      tenantId,
      locationId,
      employeeId: { not: null },
      startTime: { gte: windowStart, lte: windowEnd },
    },
    select: {
      employee: {
        select: { userId: true },
      },
    },
  });

  const userIds = shiftsAtLocation
    .map((row) => row.employee?.userId)
    .filter((id): id is string => Boolean(id));

  const existing = await prisma.conversationMember.findMany({
    where: { tenantId, conversationId: conversation.id },
    select: { userId: true },
  });

  const existingSet = new Set(existing.map((row) => row.userId));
  const toAdd = userIds.filter((id) => !existingSet.has(id));

  if (toAdd.length === 0) return;

  await prisma.conversationMember.createMany({
    data: toAdd.map((userId) =>
      withTenant(tenantId, {
        conversationId: conversation.id,
        userId,
      })
    ),
    skipDuplicates: true,
  });
}
