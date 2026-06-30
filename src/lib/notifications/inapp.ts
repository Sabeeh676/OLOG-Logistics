import type { UserRole } from "@/lib/auth/types";
import { prisma } from "@/lib/prisma";

export type CreateNotificationInput = {
  tenantId: string;
  title: string;
  message: string;
  href?: string | null;
} & (
  | { audience: "TENANT" }
  | { audience: "ROLE"; role: UserRole }
  | { audience: "USER"; userId: string }
);

export async function createNotification(
  input: CreateNotificationInput
): Promise<void> {
  if (input.audience === "TENANT") {
    await prisma.notification.create({
      data: {
        tenantId: input.tenantId,
        audience: "TENANT",
        title: input.title,
        message: input.message,
        href: input.href ?? null,
      },
    });
    return;
  }

  if (input.audience === "ROLE") {
    await prisma.notification.create({
      data: {
        tenantId: input.tenantId,
        audience: "ROLE",
        recipientRole: input.role,
        title: input.title,
        message: input.message,
        href: input.href ?? null,
      },
    });
    return;
  }

  await prisma.notification.create({
    data: {
      tenantId: input.tenantId,
      audience: "USER",
      recipientUserId: input.userId,
      title: input.title,
      message: input.message,
      href: input.href ?? null,
    },
  });
}

/** Fire-and-forget helper — never blocks callers on notification failures. */
export function queueNotification(input: CreateNotificationInput): void {
  void createNotification(input).catch((error) => {
    console.error(
      "[notification:error]",
      error instanceof Error ? error.message : error
    );
  });
}
