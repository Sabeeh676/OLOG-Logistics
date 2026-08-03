"use client";

import {
  Bell,
  Calendar,
  CalendarOff,
  CheckCheck,
  ClipboardList,
  Clock,
  Megaphone,
  MessageSquare,
  Shield,
  X,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { getMutationHeaders } from "@/lib/api/client";
import {
  formatNotificationTime,
  formatNotificationTimestamp,
  getCategoryLabel,
  getSenderInitials,
  resolveNotificationCategory,
  resolveSenderName,
} from "@/lib/notifications/presenter";
import type {
  NotificationItem,
  NotificationListResult,
} from "@/lib/notifications/types";
import { cn } from "@/lib/utils";

type NotificationPanelProps = {
  open: boolean;
  onClose: () => void;
  onUpdated?: () => void;
};

const CATEGORY_ICONS = {
  SHIFT: Calendar,
  LEAVE: CalendarOff,
  TIMESHEET: ClipboardList,
  COMPLIANCE: Shield,
  ATTENDANCE: Clock,
  ANNOUNCEMENT: Megaphone,
  MESSAGE: MessageSquare,
  SYSTEM: Bell,
} as const;

export function NotificationPanel({ open, onClose, onUpdated }: NotificationPanelProps) {
  const [notifications, setNotifications] = useState<NotificationListResult | null>(
    null
  );
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const items = notifications?.notifications ?? [];
  const unreadCount = notifications?.unreadCount ?? 0;

  const selected = useMemo(
    () => items.find((item) => item.id === selectedId) ?? null,
    [items, selectedId]
  );

  const loadNotifications = useCallback(async () => {
    setError("");
    setLoading(true);
    try {
      const response = await fetch("/api/v1/notifications", {
        credentials: "include",
        headers: { "Content-Type": "application/json" },
      });
      const body = (await response.json()) as
        | { success: true; data: NotificationListResult }
        | { error: string };

      if (!response.ok || !("success" in body)) {
        throw new Error("error" in body ? body.error : "Failed to load notifications.");
      }

      setNotifications(body.data);
      setSelectedId((current) => {
        if (current && body.data.notifications.some((n) => n.id === current)) {
          return current;
        }
        return body.data.notifications[0]?.id ?? null;
      });
      onUpdated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load notifications.");
    } finally {
      setLoading(false);
    }
  }, [onUpdated]);

  const markRead = useCallback(
    async (id: string) => {
      try {
        await fetch(`/api/v1/notifications/${id}/read`, {
          method: "POST",
          credentials: "include",
          headers: getMutationHeaders(),
        });
        await loadNotifications();
      } catch {
        // non-blocking
      }
    },
    [loadNotifications]
  );

  const markAllRead = useCallback(async () => {
    try {
      await fetch("/api/v1/notifications/read-all", {
        method: "POST",
        credentials: "include",
        headers: getMutationHeaders(),
      });
      await loadNotifications();
    } catch {
      // non-blocking
    }
  }, [loadNotifications]);

  useEffect(() => {
    if (!open) return;
    void loadNotifications();
  }, [open, loadNotifications]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <>
      <div className="fixed inset-0 z-40 bg-navy/20 backdrop-blur-[1px]" onClick={onClose} aria-hidden />

      <div
        role="dialog"
        aria-label="Notifications"
        className="fixed inset-x-3 top-[4.25rem] z-[60] flex max-h-[min(32rem,calc(100vh-5.5rem))] flex-col overflow-hidden rounded-xl border border-border bg-white shadow-2xl sm:inset-x-auto sm:right-4 sm:w-[min(calc(100vw-2rem),28rem)] lg:w-[min(calc(100vw-2rem),40rem)]"
      >
        <div className="flex items-center justify-between border-b border-border bg-canvas/60 px-4 py-3">
          <div>
            <p className="text-sm font-bold text-navy">Notifications</p>
            <p className="text-xs text-muted-foreground">
              {unreadCount > 0
                ? `${unreadCount} unread`
                : "You're all caught up"}
            </p>
          </div>
          <div className="flex items-center gap-1">
            {unreadCount > 0 ? (
              <button
                type="button"
                onClick={() => void markAllRead()}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-white hover:text-navy"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </button>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-white hover:text-navy"
              aria-label="Close notifications"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {error ? (
          <div className="border-b border-border bg-destructive/5 px-4 py-3 text-sm text-destructive">
            {error}
          </div>
        ) : null}

        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          <div
            className={cn(
              "min-h-0 overflow-y-auto border-border lg:w-[42%] lg:border-r",
              selected ? "max-h-40 lg:max-h-none" : "flex-1"
            )}
          >
            {loading && items.length === 0 ? (
              <div className="px-4 py-10 text-center text-sm text-muted-foreground">
                Loading notifications…
              </div>
            ) : items.length === 0 ? (
              <div className="flex flex-col items-center px-6 py-12 text-center">
                <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-muted">
                  <Bell className="h-5 w-5 text-muted-foreground" />
                </span>
                <p className="text-sm font-semibold text-navy">No notifications yet</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Shift updates, leave requests, and alerts will appear here.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {items.map((item) => (
                  <NotificationListRow
                    key={item.id}
                    item={item}
                    selected={item.id === selectedId}
                    onSelect={() => {
                      setSelectedId(item.id);
                      if (!item.readAt) {
                        void markRead(item.id);
                      }
                    }}
                  />
                ))}
              </ul>
            )}
          </div>

          {selected ? (
            <NotificationDetail
              item={selected}
              onClosePanel={onClose}
              onMarkRead={() => void markRead(selected.id)}
            />
          ) : (
            <div className="hidden flex-1 items-center justify-center bg-canvas/30 px-6 lg:flex">
              <p className="text-center text-sm text-muted-foreground">
                Select a notification to read the full message.
              </p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

function NotificationListRow({
  item,
  selected,
  onSelect,
}: {
  item: NotificationItem;
  selected: boolean;
  onSelect: () => void;
}) {
  const category = resolveNotificationCategory(item);
  const senderName = resolveSenderName(item);
  const Icon = CATEGORY_ICONS[category];

  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        className={cn(
          "flex w-full gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/60",
          selected && "bg-orange/5",
          !item.readAt && "bg-orange/[0.03]"
        )}
      >
        <span
          className={cn(
            "relative mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold",
            item.readAt
              ? "bg-muted text-muted-foreground"
              : "bg-navy text-white"
          )}
        >
          {getSenderInitials(senderName)}
          {!item.readAt ? (
            <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-orange" />
          ) : null}
        </span>

        <span className="min-w-0 flex-1">
          <span className="flex items-start justify-between gap-2">
            <span className="truncate text-sm font-semibold text-navy">{senderName}</span>
            <span className="shrink-0 text-[11px] text-muted-foreground">
              {formatNotificationTime(item.createdAt)}
            </span>
          </span>
          <span className="mt-0.5 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-orange">
            <Icon className="h-3 w-3" />
            {getCategoryLabel(category)}
          </span>
          <span className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
            <span className="font-medium text-foreground">{item.title}. </span>
            {item.message}
          </span>
        </span>
      </button>
    </li>
  );
}

function NotificationDetail({
  item,
  onClosePanel,
  onMarkRead,
}: {
  item: NotificationItem;
  onClosePanel: () => void;
  onMarkRead: () => void;
}) {
  const category = resolveNotificationCategory(item);
  const senderName = resolveSenderName(item);
  const Icon = CATEGORY_ICONS[category];

  const action = item.href ? (
    <Link
      href={item.href}
      onClick={() => {
        if (!item.readAt) onMarkRead();
        onClosePanel();
      }}
      className="inline-flex items-center justify-center rounded-lg bg-orange px-4 py-2 text-sm font-semibold text-orange-foreground transition-colors hover:bg-orange-hover"
    >
      {category === "MESSAGE"
        ? "Open conversation"
        : category === "ANNOUNCEMENT"
          ? "View announcement"
          : "View details"}
    </Link>
  ) : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-white lg:min-w-0">
      <div className="border-b border-border px-4 py-4">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-navy text-sm font-bold text-white">
            {getSenderInitials(senderName)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-base font-bold text-navy">{senderName}</p>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs font-medium text-orange">
              <Icon className="h-3.5 w-3.5" />
              {getCategoryLabel(category)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {formatNotificationTimestamp(item.createdAt)}
            </p>
          </div>
        </div>
      </div>

      <div className="flex-1 px-4 py-4">
        <h3 className="text-sm font-bold text-navy">{item.title}</h3>
        <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-foreground">
          {item.message}
        </p>
      </div>

      {action ? (
        <div className="border-t border-border bg-canvas/40 px-4 py-3">{action}</div>
      ) : null}
    </div>
  );
}

/** Hook for header bell badge + panel state. */
export function useNotifications() {
  const [open, setOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [messageUnreadCount, setMessageUnreadCount] = useState(0);

  const refreshUnreadCount = useCallback(async () => {
    try {
      const response = await fetch("/api/v1/notifications", {
        credentials: "include",
        headers: { "Content-Type": "application/json" },
      });
      const body = (await response.json()) as
        | { success: true; data: NotificationListResult }
        | { error: string };

      if (response.ok && "success" in body) {
        setUnreadCount(body.data.unreadCount);
        setMessageUnreadCount(body.data.messageUnreadCount ?? 0);
      }
    } catch {
      // badge is best-effort
    }
  }, []);

  useEffect(() => {
    void refreshUnreadCount();
    const interval = window.setInterval(() => void refreshUnreadCount(), 20_000);
    return () => window.clearInterval(interval);
  }, [refreshUnreadCount]);

  return {
    open,
    setOpen,
    unreadCount,
    messageUnreadCount,
    refreshUnreadCount,
  };
}
