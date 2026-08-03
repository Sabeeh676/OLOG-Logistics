"use client";

import {
  Check,
  Hash,
  Lock,
  Megaphone,
  MessageSquare,
  Plus,
  Send,
  UserCog,
  Users,
  X,
} from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiClient } from "@/lib/api/client";
import { ROLE_LABELS } from "@/lib/auth/types";
import type {
  AnnouncementCommentRecord,
  AnnouncementRecord,
  ChatContactRecord,
  ConversationRecord,
  ConversationDetailRecord,
  MessageRecord,
} from "@/lib/communications/types";
import { formatAppDate, formatAppTime } from "@/lib/format/date";
import {
  CHAT_ACCENT_COLORS,
  chatAccentDotStyle,
  chatAccentStyles,
} from "@/lib/communications/chat-colors";
import { useSharedNotifications } from "@/components/layout/notifications-context";
import { usePolling } from "@/hooks/use-polling";
import { cn } from "@/lib/utils";

type CommunicationsModuleProps = {
  canPostAnnouncements: boolean;
  currentUserId: string;
  currentUserName: string;
  initialAnnouncements: AnnouncementRecord[];
  initialContacts: ChatContactRecord[];
  initialConversations: ConversationRecord[];
  locations: { id: string; name: string }[];
};

type TabId = "announcements" | "chat";
type ChatSidebarView = "inbox" | "people" | "locations";

export function CommunicationsModule({
  canPostAnnouncements,
  currentUserId,
  currentUserName,
  initialAnnouncements,
  initialContacts,
  initialConversations,
  locations,
}: CommunicationsModuleProps) {
  const [tab, setTab] = useState<TabId>("announcements");
  const [announcements, setAnnouncements] = useState(initialAnnouncements);
  const [contacts, setContacts] = useState(initialContacts);
  const [conversations, setConversations] = useState(initialConversations);
  const [chatSidebar, setChatSidebar] = useState<ChatSidebarView>("inbox");
  const [activeContactId, setActiveContactId] = useState<string | null>(null);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(
    initialConversations[0]?.id ?? null
  );
  const [messages, setMessages] = useState<MessageRecord[]>([]);
  const [draft, setDraft] = useState("");
  const [announcementTitle, setAnnouncementTitle] = useState("");
  const [announcementBody, setAnnouncementBody] = useState("");
  const [postAsNotice, setPostAsNotice] = useState(false);
  const [notice, setNotice] = useState("");
  const [sending, setSending] = useState(false);
  const [loadingChat, setLoadingChat] = useState(false);
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [groupMemberIds, setGroupMemberIds] = useState<string[]>([]);
  const [groupMembersLocked, setGroupMembersLocked] = useState(false);
  const [membersModalOpen, setMembersModalOpen] = useState(false);
  const [conversationDetail, setConversationDetail] =
    useState<ConversationDetailRecord | null>(null);
  const [memberAddIds, setMemberAddIds] = useState<string[]>([]);
  const [expandedAnnouncementId, setExpandedAnnouncementId] = useState<string | null>(
    null
  );
  const [commentsByAnnouncement, setCommentsByAnnouncement] = useState<
    Record<string, AnnouncementCommentRecord[]>
  >({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const searchParams = useSearchParams();
  const deepLinkHandled = useRef(false);
  const { refreshUnreadCount } = useSharedNotifications();

  const activeContact = useMemo(
    () => contacts.find((contact) => contact.employeeId === activeContactId) ?? null,
    [contacts, activeContactId]
  );

  const activeConversation = useMemo(
    () => conversations.find((row) => row.id === activeConversationId) ?? null,
    [conversations, activeConversationId]
  );

  const messageableContacts = useMemo(
    () => contacts.filter((contact) => contact.canMessage && contact.userId),
    [contacts]
  );

  const totalChatUnread = useMemo(
    () =>
      conversations.reduce(
        (sum, conversation) => sum + (conversation.unreadCount ?? 0),
        0
      ),
    [conversations]
  );

  const refreshAnnouncements = useCallback(async () => {
    const data = await apiClient<AnnouncementRecord[]>("/api/v1/communications/announcements");
    setAnnouncements(data);
  }, []);

  const refreshContacts = useCallback(async () => {
    const data = await apiClient<ChatContactRecord[]>("/api/v1/communications/contacts");
    setContacts(data);
  }, []);

  const refreshConversations = useCallback(async () => {
    const data = await apiClient<ConversationRecord[]>("/api/v1/communications/conversations");
    setConversations(data);
  }, []);

  const markUnreadMessagesRead = useCallback(
    async (conversationId: string, loaded: MessageRecord[]) => {
      const unread = loaded.filter(
        (message) =>
          !message.isMine && !message.readByMe && !message.id.startsWith("temp-")
      );
      if (unread.length === 0) return;

      await Promise.all(
        unread.map((message) =>
          apiClient(`/api/v1/communications/messages/${message.id}/read`, {
            method: "POST",
          }).catch(() => undefined)
        )
      );

      setConversations((prev) =>
        prev.map((row) =>
          row.id === conversationId ? { ...row, unreadCount: 0 } : row
        )
      );
      void refreshUnreadCount();
    },
    [refreshUnreadCount]
  );

  const loadMessages = useCallback(
    async (conversationId: string) => {
      const data = await apiClient<MessageRecord[]>(
        `/api/v1/communications/messages?conversationId=${conversationId}`
      );
      setMessages(data);
      void markUnreadMessagesRead(conversationId, data);
    },
    [markUnreadMessagesRead]
  );

  const refreshMessages = useCallback(async () => {
    if (!activeConversationId) return;
    await loadMessages(activeConversationId);
  }, [activeConversationId, loadMessages]);

  usePolling(refreshAnnouncements, 12000, tab === "announcements");
  usePolling(refreshMessages, 4000, tab === "chat" && Boolean(activeConversationId));
  usePolling(refreshConversations, 10000, tab === "chat");
  usePolling(refreshContacts, 15000, tab === "chat" && chatSidebar === "people");

  const openConversation = useCallback(
    async (conversationId: string) => {
      setTab("chat");
      setChatSidebar("inbox");
      setActiveConversationId(conversationId);
      setActiveContactId(null);
      setNotice("");
      setLoadingChat(true);
      try {
        await loadMessages(conversationId);
      } catch (err) {
        setNotice(err instanceof Error ? err.message : "Failed to open conversation");
      } finally {
        setLoadingChat(false);
      }
    },
    [loadMessages]
  );

  async function openContact(contact: ChatContactRecord) {
    if (!contact.canMessage || !contact.userId) {
      setNotice("This team member does not have a portal account yet.");
      return;
    }

    setTab("chat");
    setChatSidebar("people");
    setActiveContactId(contact.employeeId);
    setNotice("");
    setLoadingChat(true);

    try {
      let nextConversationId = contact.conversationId;

      if (!nextConversationId) {
        const conversation = await apiClient<ConversationRecord>(
          "/api/v1/communications/conversations",
          {
            method: "POST",
            body: JSON.stringify({ targetUserId: contact.userId }),
          }
        );
        nextConversationId = conversation.id;
        setContacts((prev) =>
          prev.map((row) =>
            row.employeeId === contact.employeeId
              ? { ...row, conversationId: conversation.id }
              : row
          )
        );
        await refreshConversations();
      }

      setActiveConversationId(nextConversationId);
      await loadMessages(nextConversationId);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Failed to open conversation");
    } finally {
      setLoadingChat(false);
    }
  }

  async function joinLocationChannel(locationId: string) {
    setLoadingChat(true);
    setNotice("");
    try {
      const conversation = await apiClient<ConversationRecord>(
        "/api/v1/communications/conversations",
        {
          method: "POST",
          body: JSON.stringify({ kind: "location", locationId }),
        }
      );
      await refreshConversations();
      await openConversation(conversation.id);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Failed to open location channel");
    } finally {
      setLoadingChat(false);
    }
  }

  async function createGroupChat(e: React.FormEvent) {
    e.preventDefault();
    if (!groupName.trim() || groupMemberIds.length === 0) return;

    setSending(true);
    setNotice("");
    try {
      const conversation = await apiClient<ConversationRecord>(
        "/api/v1/communications/conversations",
        {
          method: "POST",
          body: JSON.stringify({
            kind: "group",
            name: groupName.trim(),
            memberUserIds: groupMemberIds,
            ...(canPostAnnouncements ? { membersLocked: groupMembersLocked } : {}),
          }),
        }
      );
      setGroupModalOpen(false);
      setGroupName("");
      setGroupMemberIds([]);
      setGroupMembersLocked(false);
      await refreshConversations();
      await openConversation(conversation.id);
      setNotice(`Group "${conversation.displayName}" created.`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Failed to create group chat");
    } finally {
      setSending(false);
    }
  }

  async function setConversationAccentColor(
    conversationId: string,
    accentColor: string | null
  ) {
    setSending(true);
    setNotice("");
    try {
      const updated = await apiClient<ConversationRecord>(
        `/api/v1/communications/conversations/${conversationId}`,
        {
          method: "PATCH",
          body: JSON.stringify({ accentColor }),
        }
      );
      setConversations((prev) =>
        prev.map((row) =>
          row.id === conversationId ? { ...row, accentColor: updated.accentColor } : row
        )
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Failed to update chat color");
    } finally {
      setSending(false);
    }
  }

  async function openMembersModal() {
    if (!activeConversationId) return;
    setMembersModalOpen(true);
    setMemberAddIds([]);
    setSending(true);
    try {
      const detail = await apiClient<ConversationDetailRecord>(
        `/api/v1/communications/conversations/${activeConversationId}`
      );
      setConversationDetail(detail);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Failed to load members");
      setMembersModalOpen(false);
    } finally {
      setSending(false);
    }
  }

  async function addMembersToConversation() {
    if (!activeConversationId || memberAddIds.length === 0) return;
    setSending(true);
    setNotice("");
    try {
      const detail = await apiClient<ConversationDetailRecord>(
        `/api/v1/communications/conversations/${activeConversationId}/members`,
        {
          method: "POST",
          body: JSON.stringify({ memberUserIds: memberAddIds }),
        }
      );
      setConversationDetail(detail);
      setMemberAddIds([]);
      await refreshConversations();
      setNotice("Members added.");
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Failed to add members");
    } finally {
      setSending(false);
    }
  }

  async function removeMemberFromConversation(userId: string) {
    if (!activeConversationId) return;
    setSending(true);
    setNotice("");
    try {
      const detail = await apiClient<ConversationDetailRecord>(
        `/api/v1/communications/conversations/${activeConversationId}/members?userId=${userId}`,
        { method: "DELETE" }
      );
      setConversationDetail(detail);
      await refreshConversations();
      if (userId === currentUserId) {
        setMembersModalOpen(false);
        setActiveConversationId(null);
        setMessages([]);
      }
      setNotice("Member updated.");
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Failed to remove member");
    } finally {
      setSending(false);
    }
  }

  useEffect(() => {
    if (deepLinkHandled.current) return;

    const tabParam = searchParams.get("tab");
    const userIdParam = searchParams.get("userId");
    const conversationIdParam = searchParams.get("conversationId");

    if (tabParam === "announcements") {
      setTab("announcements");
      deepLinkHandled.current = true;
      return;
    }

    if (tabParam === "chat" && conversationIdParam) {
      deepLinkHandled.current = true;
      void openConversation(conversationIdParam);
      return;
    }

    if (tabParam === "chat" && userIdParam) {
      const contact = contacts.find((row) => row.userId === userIdParam);
      if (contact) {
        deepLinkHandled.current = true;
        void openContact(contact);
      }
    }
  }, [contacts, openConversation, searchParams]);

  async function sendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!activeConversationId || !draft.trim()) return;

    const content = draft.trim();
    const optimistic: MessageRecord = {
      id: `temp-${Date.now()}`,
      conversationId: activeConversationId,
      senderId: currentUserId,
      senderName: currentUserName,
      content,
      createdAt: new Date().toISOString(),
      isMine: true,
      readByMe: true,
      readByOthersCount: 0,
      recipientCount: Math.max((activeConversation?.memberCount ?? 2) - 1, 1),
    };

    setDraft("");
    setMessages((prev) => [...prev, optimistic]);
    setSending(true);
    setNotice("");

    try {
      const saved = await apiClient<MessageRecord>("/api/v1/communications/messages", {
        method: "POST",
        body: JSON.stringify({ conversationId: activeConversationId, content }),
      });
      setMessages((prev) =>
        prev.map((message) => (message.id === optimistic.id ? saved : message))
      );
      await refreshConversations();
    } catch (err) {
      setMessages((prev) => prev.filter((message) => message.id !== optimistic.id));
      setDraft(content);
      setNotice(err instanceof Error ? err.message : "Failed to send message");
    } finally {
      setSending(false);
    }
  }

  async function markAnnouncementRead(id: string) {
    try {
      await apiClient(`/api/v1/communications/announcements/${id}/read`, {
        method: "POST",
      });
      setAnnouncements((prev) =>
        prev.map((item) => (item.id === id ? { ...item, readByMe: true } : item))
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Failed to mark announcement read");
    }
  }

  async function loadComments(announcementId: string) {
    const comments = await apiClient<AnnouncementCommentRecord[]>(
      `/api/v1/communications/announcements/${announcementId}/comments`
    );
    setCommentsByAnnouncement((prev) => ({ ...prev, [announcementId]: comments }));
  }

  async function toggleAnnouncementComments(announcementId: string) {
    if (expandedAnnouncementId === announcementId) {
      setExpandedAnnouncementId(null);
      return;
    }
    setExpandedAnnouncementId(announcementId);
    if (!commentsByAnnouncement[announcementId]) {
      try {
        await loadComments(announcementId);
      } catch (err) {
        setNotice(err instanceof Error ? err.message : "Failed to load comments");
      }
    }
  }

  async function postComment(e: React.FormEvent, announcementId: string) {
    e.preventDefault();
    const content = commentDrafts[announcementId]?.trim();
    if (!content) return;

    setSending(true);
    try {
      const created = await apiClient<AnnouncementCommentRecord>(
        `/api/v1/communications/announcements/${announcementId}/comments`,
        {
          method: "POST",
          body: JSON.stringify({ content }),
        }
      );
      setCommentsByAnnouncement((prev) => ({
        ...prev,
        [announcementId]: [...(prev[announcementId] ?? []), created],
      }));
      setCommentDrafts((prev) => ({ ...prev, [announcementId]: "" }));
      setAnnouncements((prev) =>
        prev.map((item) =>
          item.id === announcementId
            ? { ...item, commentCount: item.commentCount + 1 }
            : item
        )
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Failed to post comment");
    } finally {
      setSending(false);
    }
  }

  async function postAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    if (!announcementTitle.trim() || !announcementBody.trim()) return;

    setSending(true);
    setNotice("");

    try {
      const created = await apiClient<AnnouncementRecord>(
        "/api/v1/communications/announcements",
        {
          method: "POST",
          body: JSON.stringify({
            title: announcementTitle.trim(),
            content: announcementBody.trim(),
            scope: "COMPANY_WIDE",
            isNotice: postAsNotice,
          }),
        }
      );
      setAnnouncements((prev) => [created, ...prev]);
      setAnnouncementTitle("");
      setAnnouncementBody("");
      setPostAsNotice(false);
      setNotice(postAsNotice ? "Notice posted (read-only channel)." : "Announcement posted to all employees.");
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Failed to post announcement");
    } finally {
      setSending(false);
    }
  }

  const chatTitle =
    activeConversation?.displayName ??
    (activeContact ? activeContact.name : "Select a conversation");

  const chatSubtitle =
    activeConversation?.type === "GROUP"
      ? [
          activeConversation.adminOnlyPost ? "Admin broadcast" : "Group",
          activeConversation.membersLocked ? "Locked membership" : null,
          `${activeConversation.memberCount} members`,
        ]
          .filter(Boolean)
          .join(" · ")
      : activeConversation?.type === "LOCATION"
        ? "Location channel"
        : activeContact
          ? "Direct message"
          : "Messages update every few seconds";

  const canPostInActiveChat = activeConversation?.canPostMessage ?? true;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-navy">Communications</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Company news feed, group chats, location channels, and direct messaging.
        </p>
      </div>

      <div className="flex gap-2 border-b border-border pb-1">
        <button
          type="button"
          onClick={() => setTab("announcements")}
          className={cn(
            "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors",
            tab === "announcements"
              ? "bg-navy text-white"
              : "text-muted-foreground hover:bg-slate-100"
          )}
        >
          <Megaphone className="h-4 w-4" />
          News Feed
        </button>
        <button
          type="button"
          onClick={() => setTab("chat")}
          className={cn(
            "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors",
            tab === "chat"
              ? "bg-navy text-white"
              : "text-muted-foreground hover:bg-slate-100"
          )}
        >
          <MessageSquare className="h-4 w-4" />
          Team Chat
          {totalChatUnread > 0 ? (
            <span
              className={cn(
                "inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[10px] font-bold",
                tab === "chat"
                  ? "bg-orange text-orange-foreground"
                  : "bg-orange text-orange-foreground"
              )}
              aria-label={`${totalChatUnread} unread messages`}
            >
              {totalChatUnread > 99 ? "99+" : totalChatUnread}
            </span>
          ) : null}
        </button>
      </div>

      {notice && (
        <div className="rounded-lg border border-orange/30 bg-orange/5 px-4 py-3 text-sm text-navy">
          {notice}
        </div>
      )}

      {tab === "announcements" ? (
        <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
          <section className="space-y-4">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              Company Updates
            </h3>
            {announcements.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-white p-8 text-center text-sm text-muted-foreground">
                No announcements yet.
              </div>
            ) : (
              announcements.map((announcement) => (
                <article
                  key={announcement.id}
                  className={cn(
                    "rounded-xl border bg-white p-5 shadow-sm",
                    announcement.readByMe ? "border-border" : "border-orange/40"
                  )}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h4 className="font-semibold text-navy">
                        {announcement.title}
                        {!announcement.commentsEnabled ? (
                          <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600">
                            Notice
                          </span>
                        ) : null}
                      </h4>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {announcement.authorName} · {formatAppDate(announcement.publishedAt)}
                      </p>
                    </div>
                    {!announcement.readByMe && (
                      <span className="rounded-full bg-orange/10 px-2 py-0.5 text-xs font-medium text-orange">
                        New
                      </span>
                    )}
                  </div>
                  <p className="mt-3 whitespace-pre-wrap text-sm text-slate-700">
                    {announcement.content}
                  </p>
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    {!announcement.readByMe && (
                      <button
                        type="button"
                        onClick={() => markAnnouncementRead(announcement.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-navy hover:bg-slate-50"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Mark as Read
                      </button>
                    )}
                    {!announcement.commentsEnabled ? (
                      <span className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground">
                        Read-only notice
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void toggleAnnouncementComments(announcement.id)}
                        className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-navy hover:bg-slate-50"
                      >
                        {expandedAnnouncementId === announcement.id
                          ? "Hide comments"
                          : `${announcement.commentCount} comment${announcement.commentCount === 1 ? "" : "s"}`}
                      </button>
                    )}
                  </div>

                  {announcement.commentsEnabled && expandedAnnouncementId === announcement.id && (
                    <div className="mt-4 space-y-3 border-t border-border pt-4">
                      {(commentsByAnnouncement[announcement.id] ?? []).map((comment) => (
                        <div key={comment.id} className="rounded-lg bg-slate-50 px-3 py-2">
                          <p className="text-xs font-medium text-navy">{comment.authorName}</p>
                          <p className="mt-1 text-sm text-slate-700">{comment.content}</p>
                          <p className="mt-1 text-[10px] text-muted-foreground">
                            {formatAppTime(comment.createdAt)}
                          </p>
                        </div>
                      ))}
                      <form
                        onSubmit={(e) => void postComment(e, announcement.id)}
                        className="flex gap-2"
                      >
                        <input
                          value={commentDrafts[announcement.id] ?? ""}
                          onChange={(e) =>
                            setCommentDrafts((prev) => ({
                              ...prev,
                              [announcement.id]: e.target.value,
                            }))
                          }
                          placeholder="Add a comment…"
                          className="flex-1 rounded-lg border border-border px-3 py-2 text-sm"
                        />
                        <button
                          type="submit"
                          disabled={sending}
                          className="rounded-lg bg-navy px-3 py-2 text-sm font-medium text-white disabled:opacity-60"
                        >
                          Reply
                        </button>
                      </form>
                    </div>
                  )}
                </article>
              ))
            )}
          </section>

          {canPostAnnouncements && (
            <aside className="rounded-xl border border-border bg-white p-5 shadow-sm">
              <h3 className="font-semibold text-navy">Post Announcement</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                Broadcasts to all employees in your company.
              </p>
              <form onSubmit={postAnnouncement} className="mt-4 space-y-3">
                <input
                  value={announcementTitle}
                  onChange={(e) => setAnnouncementTitle(e.target.value)}
                  placeholder="Title"
                  className="w-full rounded-lg border border-border px-3 py-2 text-sm"
                />
                <textarea
                  value={announcementBody}
                  onChange={(e) => setAnnouncementBody(e.target.value)}
                  placeholder="Message to the team…"
                  rows={6}
                  className="w-full rounded-lg border border-border px-3 py-2 text-sm"
                />
                <label className="flex items-start gap-2 text-sm text-navy">
                  <input
                    type="checkbox"
                    checked={postAsNotice}
                    onChange={(e) => setPostAsNotice(e.target.checked)}
                    className="mt-1"
                  />
                  <span>
                    Post as notice (read-only)
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      Employees can read but cannot comment on notice channels.
                    </span>
                  </span>
                </label>
                <button
                  type="submit"
                  disabled={sending}
                  className="w-full rounded-lg bg-orange px-4 py-2 text-sm font-semibold text-white hover:bg-orange/90 disabled:opacity-60"
                >
                  {sending ? "Posting…" : postAsNotice ? "Publish Notice" : "Publish Announcement"}
                </button>
              </form>
            </aside>
          )}
        </div>
      ) : (
        <div className="grid min-h-[560px] gap-0 overflow-hidden rounded-xl border border-border bg-white shadow-sm lg:grid-cols-[300px_1fr]">
          <aside className="border-b border-border lg:border-b-0 lg:border-r">
            <div className="flex border-b border-border">
              {(["inbox", "people", "locations"] as ChatSidebarView[]).map((view) => (
                <button
                  key={view}
                  type="button"
                  onClick={() => setChatSidebar(view)}
                  className={cn(
                    "flex flex-1 items-center justify-center gap-1.5 px-2 py-2.5 text-xs font-medium capitalize transition-colors",
                    chatSidebar === view
                      ? "border-b-2 border-orange text-navy"
                      : "text-muted-foreground hover:bg-slate-50"
                  )}
                >
                  {view}
                  {view === "inbox" && totalChatUnread > 0 ? (
                    <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-orange px-1 text-[10px] font-bold text-orange-foreground">
                      {totalChatUnread > 99 ? "99+" : totalChatUnread}
                    </span>
                  ) : null}
                </button>
              ))}
            </div>

            {chatSidebar === "inbox" && (
              <>
                <div className="flex items-center justify-between border-b border-border px-3 py-2">
                  <span className="text-xs font-semibold uppercase text-muted-foreground">
                    Conversations
                  </span>
                  <button
                    type="button"
                    onClick={() => setGroupModalOpen(true)}
                    className="rounded-md p-1 text-navy hover:bg-slate-100"
                    title="Create group chat"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
                <div className="max-h-[460px] overflow-y-auto">
                  {conversations.length === 0 ? (
                    <p className="p-4 text-sm text-muted-foreground">No conversations yet.</p>
                  ) : (
                    conversations.map((conversation) => {
                      const accent = chatAccentStyles(conversation.accentColor);
                      const unread = conversation.unreadCount ?? 0;
                      return (
                      <button
                        key={conversation.id}
                        type="button"
                        onClick={() => void openConversation(conversation.id)}
                        className={cn(
                          "flex w-full items-start gap-2 border-b border-border px-4 py-3 text-left transition-colors",
                          accent.bgClass,
                          accent.borderClass !== "border-border" && "border-l-4",
                          unread > 0 && "bg-orange/5",
                          activeConversationId === conversation.id
                            ? "bg-orange/10"
                            : "hover:bg-slate-50"
                        )}
                        style={
                          conversation.accentColor
                            ? { borderLeftColor: chatAccentDotStyle(conversation.accentColor) }
                            : undefined
                        }
                      >
                        <span
                          className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{
                            backgroundColor:
                              unread > 0
                                ? "#FF6B00"
                                : chatAccentDotStyle(conversation.accentColor) ?? "#cbd5e1",
                          }}
                        />
                        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span
                          className={cn(
                            "text-sm text-navy",
                            unread > 0 ? "font-semibold" : "font-medium"
                          )}
                        >
                          {conversation.displayName}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {conversation.type === "DIRECT"
                            ? "Direct"
                            : conversation.type === "GROUP"
                              ? [
                                  conversation.adminOnlyPost ? "Admin channel" : "Group",
                                  conversation.membersLocked ? "Locked" : null,
                                  `${conversation.memberCount} members`,
                                ]
                                  .filter(Boolean)
                                  .join(" · ")
                              : "Location"}
                          {conversation.lastMessage
                            ? ` · ${conversation.lastMessage.slice(0, 40)}`
                            : ""}
                        </span>
                        </span>
                        {unread > 0 ? (
                          <span className="mt-0.5 inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-orange px-1.5 text-[10px] font-bold text-orange-foreground">
                            {unread > 99 ? "99+" : unread}
                          </span>
                        ) : null}
                      </button>
                    );
                    })
                  )}
                </div>
              </>
            )}

            {chatSidebar === "people" && (
              <>
                <div className="flex items-center gap-2 border-b border-border px-4 py-3">
                  <Users className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm font-semibold text-navy">Direct Messages</span>
                </div>
                <div className="max-h-[460px] overflow-y-auto">
                  {contacts.length === 0 ? (
                    <p className="p-4 text-sm text-muted-foreground">No team members found.</p>
                  ) : (
                    contacts.map((contact) => (
                      <button
                        key={contact.employeeId}
                        type="button"
                        onClick={() => openContact(contact)}
                        disabled={!contact.canMessage}
                        className={cn(
                          "flex w-full flex-col items-start gap-0.5 border-b border-border px-4 py-3 text-left transition-colors",
                          activeContactId === contact.employeeId
                            ? "bg-orange/5"
                            : "hover:bg-slate-50",
                          !contact.canMessage && "cursor-not-allowed opacity-50"
                        )}
                      >
                        <span className="text-sm font-medium text-navy">{contact.name}</span>
                        <span className="text-xs text-muted-foreground">
                          {ROLE_LABELS[contact.role]} · {contact.employeeCode}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              </>
            )}

            {chatSidebar === "locations" && (
              <>
                <div className="flex items-center gap-2 border-b border-border px-4 py-3">
                  <Hash className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm font-semibold text-navy">Location Channels</span>
                </div>
                <div className="max-h-[460px] overflow-y-auto">
                  {locations.length === 0 ? (
                    <p className="p-4 text-sm text-muted-foreground">
                      No locations configured. Add locations in Settings.
                    </p>
                  ) : (
                    locations.map((location) => (
                      <button
                        key={location.id}
                        type="button"
                        onClick={() => void joinLocationChannel(location.id)}
                        className="flex w-full flex-col items-start gap-0.5 border-b border-border px-4 py-3 text-left hover:bg-slate-50"
                      >
                        <span className="text-sm font-medium text-navy">{location.name}</span>
                        <span className="text-xs text-muted-foreground">Open channel</span>
                      </button>
                    ))
                  )}
                </div>
              </>
            )}
          </aside>

          <section className="flex min-h-[400px] flex-col">
            <div className="border-b border-border px-4 py-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-semibold text-navy">{chatTitle}</h3>
                  <p className="text-xs text-muted-foreground">{chatSubtitle}</p>
                </div>
                {activeConversation && (
                  <div className="flex shrink-0 flex-col items-end gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                        Color
                      </span>
                      <button
                        type="button"
                        title="Default color"
                        onClick={() =>
                          void setConversationAccentColor(activeConversation.id, null)
                        }
                        className={cn(
                          "h-5 w-5 rounded-full border-2 border-slate-300 bg-white",
                          !activeConversation.accentColor && "ring-2 ring-navy ring-offset-1"
                        )}
                      />
                      {CHAT_ACCENT_COLORS.map((color) => (
                        <button
                          key={color.slug}
                          type="button"
                          title={color.label}
                          onClick={() =>
                            void setConversationAccentColor(activeConversation.id, color.slug)
                          }
                          className={cn(
                            "h-5 w-5 rounded-full border border-white shadow-sm",
                            activeConversation.accentColor === color.slug &&
                              "ring-2 ring-navy ring-offset-1"
                          )}
                          style={{ backgroundColor: color.hex }}
                        />
                      ))}
                    </div>
                    {activeConversation.type !== "DIRECT" && (
                      <button
                        type="button"
                        onClick={() => void openMembersModal()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium text-navy hover:bg-slate-50"
                      >
                        <UserCog className="h-3.5 w-3.5" />
                        Members
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
              {loadingChat ? (
                <p className="text-sm text-muted-foreground">Loading conversation…</p>
              ) : !activeConversationId ? (
                <p className="text-sm text-muted-foreground">
                  Choose a conversation, team member, or location channel.
                </p>
              ) : messages.length === 0 ? (
                <p className="text-sm text-muted-foreground">No messages yet. Start the conversation.</p>
              ) : (
                messages.map((message) => (
                  <div
                    key={message.id}
                    className={cn("flex", message.isMine ? "justify-end" : "justify-start")}
                  >
                    <div
                      className={cn(
                        "max-w-[80%] rounded-2xl px-4 py-2 text-sm",
                        message.isMine
                          ? "bg-navy text-white"
                          : "bg-slate-100 text-slate-800"
                      )}
                    >
                      {!message.isMine && (
                        <p className="mb-1 text-[11px] font-medium opacity-70">
                          {message.senderName}
                        </p>
                      )}
                      <p className="whitespace-pre-wrap">{message.content}</p>
                      <div
                        className={cn(
                          "mt-1 flex items-center gap-2 text-[10px]",
                          message.isMine ? "text-white/70" : "text-muted-foreground"
                        )}
                      >
                        <span>{formatAppTime(message.createdAt)}</span>
                        {message.isMine && message.recipientCount > 0 && (
                          <span>
                            Read {message.readByOthersCount}/{message.recipientCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={sendMessage} className="flex gap-2 border-t border-border p-4">
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={
                  !activeConversationId
                    ? "Select a conversation first"
                    : canPostInActiveChat
                      ? "Type a message…"
                      : "Only administrators can post in this channel"
                }
                disabled={!activeConversationId || sending || !canPostInActiveChat}
                className="flex-1 rounded-lg border border-border px-3 py-2 text-sm disabled:bg-slate-50"
              />
              <button
                type="submit"
                disabled={
                  !activeConversationId || sending || !draft.trim() || !canPostInActiveChat
                }
                className="inline-flex items-center gap-2 rounded-lg bg-orange px-4 py-2 text-sm font-semibold text-white hover:bg-orange/90 disabled:opacity-60"
              >
                <Send className="h-4 w-4" />
                Send
              </button>
            </form>
          </section>
        </div>
      )}

      {groupModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl">
            <h3 className="text-lg font-semibold text-navy">Create Group Chat</h3>
            <form onSubmit={createGroupChat} className="mt-4 space-y-3">
              <input
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder="Group name"
                className="w-full rounded-lg border border-border px-3 py-2 text-sm"
              />
              <div className="max-h-48 overflow-y-auto rounded-lg border border-border p-2">
                {messageableContacts.map((contact) => (
                  <label
                    key={contact.employeeId}
                    className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 hover:bg-slate-50"
                  >
                    <input
                      type="checkbox"
                      checked={groupMemberIds.includes(contact.userId!)}
                      onChange={(e) => {
                        const userId = contact.userId!;
                        setGroupMemberIds((prev) =>
                          e.target.checked
                            ? [...prev, userId]
                            : prev.filter((id) => id !== userId)
                        );
                      }}
                    />
                    <span className="text-sm text-navy">{contact.name}</span>
                  </label>
                ))}
              </div>
              {canPostAnnouncements && (
                <label className="flex items-start gap-2 text-sm text-navy">
                  <input
                    type="checkbox"
                    checked={groupMembersLocked}
                    onChange={(e) => setGroupMembersLocked(e.target.checked)}
                    className="mt-1"
                  />
                  <span>
                    <span className="inline-flex items-center gap-1 font-medium">
                      <Lock className="h-3.5 w-3.5" />
                      Lock membership
                    </span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      Only administrators and supervisors can add or remove members.
                    </span>
                  </span>
                </label>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setGroupModalOpen(false)}
                  className="rounded-lg border border-border px-4 py-2 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={sending || !groupName.trim() || groupMemberIds.length === 0}
                  className="rounded-lg bg-orange px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                >
                  Create
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {membersModalOpen && conversationDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <div>
                <h3 className="text-lg font-semibold text-navy">Manage Members</h3>
                <p className="text-xs text-muted-foreground">
                  {conversationDetail.displayName}
                  {conversationDetail.membersLocked ? " · Locked group" : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMembersModalOpen(false)}
                className="rounded-md p-1 text-muted-foreground hover:bg-muted"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              <ul className="space-y-2">
                {conversationDetail.members.map((member) => (
                  <li
                    key={member.userId}
                    className="flex items-center justify-between rounded-lg border border-border px-3 py-2"
                  >
                    <div>
                      <p className="text-sm font-medium text-navy">
                        {member.name}
                        {member.isMe ? " (you)" : ""}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {ROLE_LABELS[member.role]}
                      </p>
                    </div>
                    {conversationDetail.canManageMembers && !member.isMe && (
                        <button
                          type="button"
                          disabled={sending}
                          onClick={() => void removeMemberFromConversation(member.userId)}
                          className="text-xs font-medium text-red-600 hover:underline disabled:opacity-60"
                        >
                          Remove
                        </button>
                      )}
                    {member.isMe &&
                      !conversationDetail.systemKey &&
                      (!conversationDetail.membersLocked ||
                        conversationDetail.canManageMembers) && (
                        <button
                          type="button"
                          disabled={sending}
                          onClick={() => void removeMemberFromConversation(member.userId)}
                          className="text-xs font-medium text-navy hover:underline disabled:opacity-60"
                        >
                          Leave
                        </button>
                      )}
                  </li>
                ))}
              </ul>

              {conversationDetail.canManageMembers && (
                <div className="space-y-2 border-t border-border pt-4">
                  <p className="text-sm font-medium text-navy">Add members</p>
                  <div className="max-h-40 overflow-y-auto rounded-lg border border-border p-2">
                    {messageableContacts
                      .filter(
                        (contact) =>
                          contact.userId &&
                          !conversationDetail.participantIds.includes(contact.userId)
                      )
                      .map((contact) => (
                        <label
                          key={contact.employeeId}
                          className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 hover:bg-slate-50"
                        >
                          <input
                            type="checkbox"
                            checked={memberAddIds.includes(contact.userId!)}
                            onChange={(e) => {
                              const userId = contact.userId!;
                              setMemberAddIds((prev) =>
                                e.target.checked
                                  ? [...prev, userId]
                                  : prev.filter((id) => id !== userId)
                              );
                            }}
                          />
                          <span className="text-sm text-navy">{contact.name}</span>
                        </label>
                      ))}
                  </div>
                  <button
                    type="button"
                    disabled={sending || memberAddIds.length === 0}
                    onClick={() => void addMembersToConversation()}
                    className="rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                  >
                    Add selected
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
