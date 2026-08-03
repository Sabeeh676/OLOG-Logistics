export type NotificationCategory =
  | "SHIFT"
  | "LEAVE"
  | "TIMESHEET"
  | "COMPLIANCE"
  | "ATTENDANCE"
  | "ANNOUNCEMENT"
  | "MESSAGE"
  | "SYSTEM";

export type NotificationItem = {
  id: string;
  title: string;
  message: string;
  href: string | null;
  category: NotificationCategory | null;
  senderName: string | null;
  createdAt: string;
  readAt: string | null;
};

export type NotificationListResult = {
  unreadCount: number;
  /** Unread chat messages (for Communications sidebar / chat alerts). */
  messageUnreadCount: number;
  /** Unread company announcements. */
  announcementUnreadCount: number;
  notifications: NotificationItem[];
};
