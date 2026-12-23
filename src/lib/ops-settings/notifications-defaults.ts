import type {
  NotificationEventDelivery,
  NotificationEventId,
  NotificationsSettings,
} from "@/lib/ops-settings/types";

export const NOTIFICATION_CHANNELS = ["web", "email", "mobile", "ack"] as const;

export const NOTIFICATION_CHANNEL_LABELS: Record<
  (typeof NOTIFICATION_CHANNELS)[number],
  string
> = {
  web: "Web",
  email: "Email",
  mobile: "Mobile",
  ack: "Ack",
};

export const NOTIFICATION_EVENT_ORDER: NotificationEventId[] = [
  "announcements",
  "recurring_announcements",
  "chat_mentions",
  "chat_messages",
  "coaching_issued",
  "document_sent",
  "station_short_of_efr_vans",
  "incident_created",
  "incident_form_sent_to_driver",
  "newsfeed",
  "newsfeed_mentions",
  "open_shift_requests",
  "open_shift_posted",
  "open_shift_updates",
  "schedule_published",
  "task_assigned",
  "task_completed",
  "time_off_decisions",
  "vto_accepted",
  "vto_offered",
  "vto_request_updates",
  "vto_requested",
  "vto_taken",
  "vto_undone",
];

export const NOTIFICATION_EVENT_LABELS: Record<NotificationEventId, string> = {
  announcements: "Announcements",
  recurring_announcements: "Recurring announcements",
  chat_mentions: "Chat mentions",
  chat_messages: "Chat messages",
  coaching_issued: "Coaching issued",
  document_sent: "Document sent",
  station_short_of_efr_vans: "Station short of EFR vans",
  incident_created: "Incident created",
  incident_form_sent_to_driver: "Incident form sent to driver",
  newsfeed: "Newsfeed",
  newsfeed_mentions: "Newsfeed mentions",
  open_shift_requests: "Open shift requests",
  open_shift_posted: "Open shift posted",
  open_shift_updates: "Open shift updates",
  schedule_published: "Schedule published",
  task_assigned: "Task assigned",
  task_completed: "Task completed",
  time_off_decisions: "Time off decisions",
  vto_accepted: "VTO accepted",
  vto_offered: "VTO offered",
  vto_request_updates: "VTO request updates",
  vto_requested: "VTO requested",
  vto_taken: "VTO taken",
  vto_undone: "VTO undone",
};

function delivery(
  web: boolean,
  email: boolean,
  mobile: boolean,
  ack: boolean
): NotificationEventDelivery {
  return { web, email, mobile, ack };
}

const DEFAULT_DELIVERY_BY_EVENT: Record<NotificationEventId, NotificationEventDelivery> = {
  announcements: delivery(true, false, true, true),
  recurring_announcements: delivery(true, false, true, false),
  chat_mentions: delivery(true, false, true, false),
  chat_messages: delivery(true, false, true, false),
  coaching_issued: delivery(true, true, true, true),
  document_sent: delivery(true, true, false, true),
  station_short_of_efr_vans: delivery(true, false, true, false),
  incident_created: delivery(true, true, false, false),
  incident_form_sent_to_driver: delivery(true, false, true, false),
  newsfeed: delivery(true, false, false, false),
  newsfeed_mentions: delivery(true, false, true, false),
  open_shift_requests: delivery(true, false, false, false),
  open_shift_posted: delivery(true, false, true, false),
  open_shift_updates: delivery(true, false, true, false),
  schedule_published: delivery(true, false, false, false),
  task_assigned: delivery(true, false, true, false),
  task_completed: delivery(true, false, false, false),
  time_off_decisions: delivery(true, false, true, false),
  vto_accepted: delivery(true, false, true, false),
  vto_offered: delivery(true, false, true, false),
  vto_request_updates: delivery(true, false, true, false),
  vto_requested: delivery(true, false, true, false),
  vto_taken: delivery(true, false, false, false),
  vto_undone: delivery(true, false, true, false),
};

export function createDefaultNotifications(): NotificationsSettings {
  return {
    events: { ...DEFAULT_DELIVERY_BY_EVENT },
  };
}

export function mergeNotificationEvents(
  base: NotificationsSettings["events"],
  patch: Record<string, unknown>
): NotificationsSettings["events"] {
  const next = { ...base };
  for (const id of NOTIFICATION_EVENT_ORDER) {
    const raw = patch[id];
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    const channels = raw as Record<string, unknown>;
    const current = next[id];
    next[id] = {
      web: typeof channels.web === "boolean" ? channels.web : current.web,
      email: typeof channels.email === "boolean" ? channels.email : current.email,
      mobile: typeof channels.mobile === "boolean" ? channels.mobile : current.mobile,
      ack: typeof channels.ack === "boolean" ? channels.ack : current.ack,
    };
  }
  return next;
}