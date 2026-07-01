import type { NotificationCategory, NotificationItem } from "@/lib/notifications/types";

const CATEGORY_LABELS: Record<NotificationCategory, string> = {
  SHIFT: "Scheduling",
  LEAVE: "Leave",
  TIMESHEET: "Timesheets",
  COMPLIANCE: "Compliance",
  ATTENDANCE: "Attendance",
  ANNOUNCEMENT: "Announcement",
  MESSAGE: "Direct message",
  SYSTEM: "System",
};

export function inferCategoryFromTitle(title: string): NotificationCategory {
  const lower = title.toLowerCase();
  if (lower.includes("announcement")) return "ANNOUNCEMENT";
  if (lower.includes("message") || lower.includes("chat")) return "MESSAGE";
  if (lower.includes("dispatch") || lower.includes("route")) return "SHIFT";
  if (lower.includes("shift")) return "SHIFT";
  if (lower.includes("leave")) return "LEAVE";
  if (lower.includes("timesheet")) return "TIMESHEET";
  if (lower.includes("license")) return "COMPLIANCE";
  if (
    lower.includes("clock") ||
    lower.includes("bounds") ||
    lower.includes("missed")
  ) {
    return "ATTENDANCE";
  }
  return "SYSTEM";
}

/** Best-effort sender when legacy rows lack senderName. */
export function inferSenderName(item: NotificationItem): string {
  if (item.senderName?.trim()) {
    return item.senderName.trim();
  }

  const msg = item.message;
  const posted = /^(.+?)\s+posted\b/i.exec(msg);
  if (posted?.[1]) {
    return posted[1].trim();
  }

  const directMessage = /^(.+?):\s/.exec(msg);
  if (directMessage?.[1] && item.title.toLowerCase().includes("message")) {
    return directMessage[1].trim();
  }

  const submitted = /^(.+?)\s+submitted\b/i.exec(msg);
  if (submitted?.[1]) {
    return submitted[1].trim();
  }

  const attempted = /^(.+?)\s+attempted\b/i.exec(msg);
  if (attempted?.[1]) {
    return attempted[1].trim();
  }

  const hasNot = /^(.+?)\s+has not\b/i.exec(msg);
  if (hasNot?.[1]) {
    return hasNot[1].trim();
  }

  if (/administrator/i.test(msg)) {
    return "Scheduling";
  }

  if (item.title.toLowerCase().includes("license")) {
    return "Compliance";
  }

  return "OLOG";
}

export function resolveNotificationCategory(
  item: NotificationItem
): NotificationCategory {
  return item.category ?? inferCategoryFromTitle(item.title);
}

export function resolveSenderName(item: NotificationItem): string {
  return inferSenderName(item);
}

export function getCategoryLabel(category: NotificationCategory): string {
  return CATEGORY_LABELS[category];
}

export function getSenderInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "O";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

export function formatNotificationTime(iso: string): string {
  const date = new Date(iso);
  const now = Date.now();
  const diffMs = now - date.getTime();
  const diffMin = Math.floor(diffMs / 60_000);

  if (diffMin < 1) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;

  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;

  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function formatNotificationTimestamp(iso: string): string {
  return new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}
