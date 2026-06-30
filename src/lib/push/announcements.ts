import { queueNotification } from "@/lib/notifications/inapp";
import { queueTenantPush } from "@/lib/push/notify-user";

export function notifyAnnouncementPublished(input: {
  tenantId: string;
  authorUserId: string;
  title: string;
  content: string;
}): void {
  const preview =
    input.content.length > 120
      ? `${input.content.slice(0, 119)}…`
      : input.content;

  queueNotification({
    tenantId: input.tenantId,
    audience: "TENANT",
    title: "Company announcement",
    message: `${input.title}: ${preview}`,
    href: "/dashboard/communications?tab=announcements",
  });

  queueTenantPush({
    tenantId: input.tenantId,
    title: "Company announcement",
    body: input.title,
    data: { screen: "MessagesTab", type: "announcement" },
    excludeUserId: input.authorUserId,
  });
}
