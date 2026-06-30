import type { UserRole } from "@/lib/auth/types";
import { prisma } from "@/lib/prisma";
import { sendExpoPushNotifications } from "@/lib/push/expo";

export type NotifyUserPushInput = {
  tenantId: string;
  userId: string;
  title: string;
  body: string;
  data?: Record<string, string>;
};

export type NotifyRolePushInput = {
  tenantId: string;
  roles: UserRole[];
  title: string;
  body: string;
  data?: Record<string, string>;
  excludeUserId?: string;
};

/** Delivers a push notification to all registered devices for a user. */
export async function notifyUserPush(input: NotifyUserPushInput): Promise<void> {
  const tokens = await prisma.mobilePushToken.findMany({
    where: { tenantId: input.tenantId, userId: input.userId },
    select: { token: true },
  });

  if (tokens.length === 0) return;

  await sendExpoPushNotifications(
    tokens.map((row) => ({
      to: row.token,
      title: input.title,
      body: input.body,
      sound: "default",
      data: input.data,
    }))
  );
}

/** Fire-and-forget push — never blocks callers on delivery failures. */
export function queueUserPush(input: NotifyUserPushInput): void {
  void notifyUserPush(input).catch((error) => {
    console.error("[push:user]", error instanceof Error ? error.message : error);
  });
}

export async function notifyUsersPush(
  tenantId: string,
  userIds: string[],
  title: string,
  body: string,
  data?: Record<string, string>
): Promise<void> {
  const unique = [...new Set(userIds.filter(Boolean))];
  if (unique.length === 0) return;

  await Promise.all(
    unique.map((userId) =>
      notifyUserPush({ tenantId, userId, title, body, data })
    )
  );
}

export function queueUsersPush(
  tenantId: string,
  userIds: string[],
  title: string,
  body: string,
  data?: Record<string, string>
): void {
  void notifyUsersPush(tenantId, userIds, title, body, data).catch((error) => {
    console.error("[push:users]", error instanceof Error ? error.message : error);
  });
}

export async function notifyRolePush(input: NotifyRolePushInput): Promise<void> {
  const users = await prisma.user.findMany({
    where: {
      tenantId: input.tenantId,
      isActive: true,
      role: { in: input.roles },
      ...(input.excludeUserId ? { id: { not: input.excludeUserId } } : {}),
    },
    select: { id: true },
  });

  await notifyUsersPush(
    input.tenantId,
    users.map((user) => user.id),
    input.title,
    input.body,
    input.data
  );
}

export function queueRolePush(input: NotifyRolePushInput): void {
  void notifyRolePush(input).catch((error) => {
    console.error("[push:role]", error instanceof Error ? error.message : error);
  });
}

export async function notifyTenantPush(input: {
  tenantId: string;
  title: string;
  body: string;
  data?: Record<string, string>;
  excludeUserId?: string;
}): Promise<void> {
  const users = await prisma.user.findMany({
    where: {
      tenantId: input.tenantId,
      isActive: true,
      ...(input.excludeUserId ? { id: { not: input.excludeUserId } } : {}),
    },
    select: { id: true },
  });

  await notifyUsersPush(
    input.tenantId,
    users.map((user) => user.id),
    input.title,
    input.body,
    input.data
  );
}

export function queueTenantPush(input: {
  tenantId: string;
  title: string;
  body: string;
  data?: Record<string, string>;
  excludeUserId?: string;
}): void {
  void notifyTenantPush(input).catch((error) => {
    console.error("[push:tenant]", error instanceof Error ? error.message : error);
  });
}
