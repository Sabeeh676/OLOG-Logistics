import { redirect } from "next/navigation";
import { Suspense } from "react";
import { CommunicationsModule } from "@/components/communications/communications-module";
import { enforceRouteAccess } from "@/lib/auth/guards";
import {
  ANNOUNCEMENT_POST_ROLES,
} from "@/lib/auth/communications-auth";
import {
  resolveUserDisplayName,
  serializeAnnouncement,
  type ChatContactRecord,
} from "@/lib/communications/types";
import { findDirectConversation } from "@/lib/communications/direct-chat";
import { formatFullName } from "@/lib/employees/types";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { prisma } from "@/lib/prisma";

const authorInclude = {
  employee: {
    select: {
      firstName: true,
      lastName: true,
      employeeCode: true,
    },
  },
} as const;

export default async function DashboardCommunicationsPage() {
  const session = await enforceRouteAccess("/dashboard/communications");
  const tenantId = session.user.tenantId;

  if (!tenantId) {
    redirect("/dashboard");
  }

  await ensureTenantExists(tenantId);

  const canPostAnnouncements = ANNOUNCEMENT_POST_ROLES.includes(session.user.role);
  const now = new Date();

  const [announcements, locations, initialConversations, employees] = await Promise.all([
    prisma.announcement.findMany({
      where: {
        tenantId,
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
      include: {
        readReceipts: true,
        author: { include: authorInclude },
        _count: { select: { comments: true } },
      },
      orderBy: { publishedAt: "desc" },
    }),
    prisma.location.findMany({
      where: { tenantId, isActive: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.conversation.findMany({
      where: {
        tenantId,
        isActive: true,
        members: { some: { userId: session.user.id } },
      },
      include: {
        members: {
          include: {
            user: { include: authorInclude },
          },
        },
        messages: {
          orderBy: { createdAt: "desc" },
          take: 1,
        },
        location: { select: { id: true, name: true } },
      },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.employee.findMany({
      where: { tenantId, isActive: true },
      orderBy: [{ role: "asc" }, { lastName: "asc" }],
    }),
  ]);

  const contacts: ChatContactRecord[] = [];

  for (const employee of employees) {
    if (employee.userId === session.user.id) continue;

    let conversationId: string | null = null;
    if (employee.userId) {
      const conversation = await findDirectConversation(
        tenantId,
        session.user.id,
        employee.userId
      );
      conversationId = conversation?.id ?? null;
    }

    contacts.push({
      userId: employee.userId,
      employeeId: employee.id,
      name: formatFullName(employee.firstName, employee.lastName),
      email: employee.email,
      role: employee.role,
      employeeCode: employee.employeeCode,
      canMessage: Boolean(employee.userId),
      conversationId,
    });
  }

  const currentUser = await prisma.user.findFirst({
    where: { id: session.user.id, tenantId },
    include: authorInclude,
  });

  const conversations = initialConversations.map((conversation) => {
    const others = conversation.members
      .filter((member) => member.userId !== session.user.id)
      .map((member) => resolveUserDisplayName(member.user));
    const last = conversation.messages[0];
    const displayName =
      conversation.type === "DIRECT"
        ? others.join(", ") || "Direct chat"
        : conversation.name ??
          (conversation.type === "LOCATION"
            ? conversation.location?.name
              ? `${conversation.location.name} Channel`
              : "Location channel"
            : "Group chat");

    return {
      id: conversation.id,
      type: conversation.type,
      name: conversation.name,
      displayName,
      locationId: conversation.location?.id ?? null,
      participantIds: conversation.members.map((member) => member.userId),
      participantNames: others,
      memberCount: conversation.members.length,
      lastMessage: last?.content ?? null,
      lastMessageAt: last?.createdAt.toISOString() ?? null,
      updatedAt: conversation.updatedAt.toISOString(),
    };
  });

  return (
    <Suspense
      fallback={
        <div className="text-sm text-muted-foreground">Loading communications…</div>
      }
    >
      <CommunicationsModule
        canPostAnnouncements={canPostAnnouncements}
        currentUserId={session.user.id}
        currentUserName={
          currentUser
            ? resolveUserDisplayName(currentUser)
            : session.user.name
        }
        initialAnnouncements={announcements.map((item) =>
          serializeAnnouncement(item, session.user.id)
        )}
        initialContacts={contacts}
        initialConversations={conversations}
        locations={locations}
      />
    </Suspense>
  );
}
