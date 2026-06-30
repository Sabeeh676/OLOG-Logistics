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

const conversationInclude = {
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
  input: { name: string; memberUserIds: string[] }
) {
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
      members: {
        create: memberIds.map((userId) => withTenant(tenantId, { userId })),
      },
    }),
    include: conversationInclude,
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
