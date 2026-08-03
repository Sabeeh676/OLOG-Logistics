import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { apiRequest } from "@/api/client";
import { CHAT_ACCENT_COLORS, chatAccentHex } from "@/constants/chat-colors";
import { ScreenHeader } from "@/components/ScreenHeader";
import { usePolling } from "@/hooks/usePolling";
import { colors } from "@/theme";
import type {
  Announcement,
  ChatContact,
  CommsLocation,
  Conversation,
} from "@/types/api";
import { formatDate, formatTime } from "@/utils/dates";

type HubTab = "news" | "chat";
type ChatSubview = "inbox" | "people" | "locations";

type MessagesHubScreenProps = {
  token: string;
  tenantId: string;
  onOpenChat: (
    conversationId: string,
    title: string,
    meta?: {
      type: Conversation["type"];
      memberCount: number;
      adminOnlyPost?: boolean;
      canPostMessage?: boolean;
    }
  ) => void;
  onOpenAnnouncement: (announcementId: string) => void;
  onCreateGroup: () => void;
};

function conversationSubtitle(conversation: Conversation): string {
  if (conversation.type === "GROUP") {
    const parts = [
      conversation.adminOnlyPost ? "Admin channel" : "Group",
      conversation.membersLocked ? "Locked" : null,
      `${conversation.memberCount} members`,
    ].filter(Boolean);
    return parts.join(" · ");
  }
  if (conversation.type === "LOCATION") {
    return "Location channel";
  }
  return "Direct message";
}

export function MessagesHubScreen({
  token,
  tenantId,
  onOpenChat,
  onOpenAnnouncement,
  onCreateGroup,
}: MessagesHubScreenProps) {
  const [hubTab, setHubTab] = useState<HubTab>("news");
  const [chatSubview, setChatSubview] = useState<ChatSubview>("inbox");
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [contacts, setContacts] = useState<ChatContact[]>([]);
  const [locations, setLocations] = useState<CommsLocation[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [openingUserId, setOpeningUserId] = useState<string | null>(null);
  const [joiningLocationId, setJoiningLocationId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError("");
    try {
      const [ann, convos, contactList, locationList] = await Promise.all([
        apiRequest<Announcement[]>("/api/v1/communications/announcements", {
          token,
          tenantId,
        }),
        apiRequest<Conversation[]>("/api/v1/communications/conversations", {
          token,
          tenantId,
        }),
        apiRequest<ChatContact[]>("/api/v1/communications/contacts", {
          token,
          tenantId,
        }),
        apiRequest<CommsLocation[]>("/api/v1/communications/locations", {
          token,
          tenantId,
        }),
      ]);
      setAnnouncements(ann);
      setConversations(convos);
      setContacts(contactList.filter((c) => c.canMessage));
      setLocations(locationList);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load messages.");
    }
  }, [token, tenantId]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  useEffect(() => {
    void (async () => {
      setLoading(true);
      await load();
      setLoading(false);
    })();
  }, [load]);

  usePolling(load, 12000, hubTab === "news");
  usePolling(load, 10000, hubTab === "chat");

  async function setConversationAccentColor(
    conversationId: string,
    accentColor: string | null
  ) {
    setError("");
    try {
      await apiRequest<Conversation>(
        `/api/v1/communications/conversations/${conversationId}`,
        {
          method: "PATCH",
          token,
          tenantId,
          body: { accentColor },
        }
      );
      setConversations((prev) =>
        prev.map((row) =>
          row.id === conversationId ? { ...row, accentColor } : row
        )
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update chat color.");
    }
  }

  async function openContact(contact: ChatContact) {
    if (contact.conversationId) {
      onOpenChat(contact.conversationId, contact.name, {
        type: "DIRECT",
        memberCount: 2,
      });
      return;
    }
    if (!contact.userId) return;

    setOpeningUserId(contact.userId);
    try {
      const conversation = await apiRequest<Conversation>(
        "/api/v1/communications/conversations",
        {
          method: "POST",
          token,
          tenantId,
          body: { targetUserId: contact.userId },
        }
      );
      onOpenChat(conversation.id, conversation.displayName, {
        type: conversation.type,
        memberCount: conversation.memberCount,
        adminOnlyPost: conversation.adminOnlyPost,
        canPostMessage: conversation.canPostMessage,
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open chat.");
    } finally {
      setOpeningUserId(null);
    }
  }

  async function joinLocationChannel(locationId: string) {
    setJoiningLocationId(locationId);
    setError("");
    try {
      const conversation = await apiRequest<Conversation>(
        "/api/v1/communications/conversations",
        {
          method: "POST",
          token,
          tenantId,
          body: { kind: "location", locationId },
        }
      );
      await load();
      onOpenChat(conversation.id, conversation.displayName, {
        type: conversation.type,
        memberCount: conversation.memberCount,
        adminOnlyPost: conversation.adminOnlyPost,
        canPostMessage: conversation.canPostMessage,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open location channel.");
    } finally {
      setJoiningLocationId(null);
    }
  }

  function openConversation(conversation: Conversation) {
    onOpenChat(conversation.id, conversation.displayName, {
      type: conversation.type,
      memberCount: conversation.memberCount,
      adminOnlyPost: conversation.adminOnlyPost,
      canPostMessage: conversation.canPostMessage,
    });
  }

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.orange} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="Messages"
        subtitle="News feed, group chat, and location channels"
      />

      <View style={styles.tabs}>
        {(["news", "chat"] as HubTab[]).map((key) => {
          const chatUnread =
            key === "chat"
              ? conversations.reduce((sum, row) => sum + (row.unreadCount ?? 0), 0)
              : 0;
          return (
          <Pressable
            key={key}
            style={[styles.tab, hubTab === key && styles.tabActive]}
            onPress={() => setHubTab(key)}
          >
            <Text style={[styles.tabText, hubTab === key && styles.tabTextActive]}>
              {key === "news" ? "News Feed" : "Team Chat"}
            </Text>
            {chatUnread > 0 ? (
              <View style={styles.tabBadge}>
                <Text style={styles.tabBadgeText}>
                  {chatUnread > 99 ? "99+" : chatUnread}
                </Text>
              </View>
            ) : null}
          </Pressable>
          );
        })}
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {hubTab === "news" ? (
        <FlatList
          data={announcements}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />
          }
          ListEmptyComponent={<Text style={styles.empty}>No announcements yet.</Text>}
          renderItem={({ item }) => (
            <Pressable
              style={[styles.card, !item.readByMe && styles.cardUnread]}
              onPress={() => onOpenAnnouncement(item.id)}
            >
              <View style={styles.cardHeader}>
                <Text style={styles.cardTitle}>{item.title}</Text>
                {!item.readByMe ? (
                  <View style={styles.newBadge}>
                    <Text style={styles.newBadgeText}>New</Text>
                  </View>
                ) : null}
              </View>
              <Text style={styles.cardMeta}>
                {item.authorName} · {formatDate(item.publishedAt)}
              </Text>
              <Text style={styles.preview} numberOfLines={3}>
                {item.content}
              </Text>
              <Text style={styles.commentHint}>
                {item.commentsEnabled === false
                  ? "Notice · Tap to read"
                  : `${item.commentCount} comment${item.commentCount === 1 ? "" : "s"} · Tap to read`}
              </Text>
            </Pressable>
          )}
        />
      ) : (
        <>
          <View style={styles.subTabs}>
            {(["inbox", "people", "locations"] as ChatSubview[]).map((key) => (
              <Pressable
                key={key}
                style={[styles.subTab, chatSubview === key && styles.subTabActive]}
                onPress={() => setChatSubview(key)}
              >
                <Text
                  style={[
                    styles.subTabText,
                    chatSubview === key && styles.subTabTextActive,
                  ]}
                >
                  {key.charAt(0).toUpperCase() + key.slice(1)}
                </Text>
              </Pressable>
            ))}
          </View>

          {chatSubview === "inbox" ? (
            <FlatList
              data={conversations}
              keyExtractor={(item) => item.id}
              contentContainerStyle={styles.list}
              refreshControl={
                <RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />
              }
              ListHeaderComponent={
                <Pressable style={styles.createGroupBtn} onPress={onCreateGroup}>
                  <Text style={styles.createGroupText}>+ Create group chat</Text>
                </Pressable>
              }
              ListEmptyComponent={
                <Text style={styles.empty}>No conversations yet.</Text>
              }
              renderItem={({ item }) => {
                const accentHex = chatAccentHex(item.accentColor);
                const unread = item.unreadCount ?? 0;
                return (
                <Pressable
                  style={[
                    styles.card,
                    unread > 0 ? styles.cardUnread : null,
                    accentHex
                      ? { borderLeftWidth: 4, borderLeftColor: accentHex }
                      : null,
                  ]}
                  onPress={() => openConversation(item)}
                >
                  <View style={styles.cardHeader}>
                    <View
                      style={[
                        styles.colorDot,
                        {
                          backgroundColor:
                            unread > 0 ? colors.orange : accentHex ?? colors.border,
                        },
                      ]}
                    />
                    <Text
                      style={[
                        styles.cardTitle,
                        unread > 0 ? styles.cardTitleUnread : null,
                      ]}
                    >
                      {item.displayName}
                    </Text>
                    {unread > 0 ? (
                      <View style={styles.newBadge}>
                        <Text style={styles.newBadgeText}>
                          {unread > 99 ? "99+" : unread}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={styles.cardMeta}>{conversationSubtitle(item)}</Text>
                  {item.lastMessage ? (
                    <Text style={styles.preview} numberOfLines={2}>
                      {item.lastMessage}
                    </Text>
                  ) : null}
                  {item.lastMessageAt ? (
                    <Text style={styles.timeMeta}>{formatTime(item.lastMessageAt)}</Text>
                  ) : null}
                  <View style={styles.colorPickerRow}>
                    <Pressable
                      style={[styles.colorSwatch, styles.colorSwatchDefault]}
                      onPress={() => void setConversationAccentColor(item.id, null)}
                    />
                    {CHAT_ACCENT_COLORS.map((color) => (
                      <Pressable
                        key={color.slug}
                        style={[
                          styles.colorSwatch,
                          { backgroundColor: color.hex },
                          item.accentColor === color.slug && styles.colorSwatchActive,
                        ]}
                        onPress={() =>
                          void setConversationAccentColor(item.id, color.slug)
                        }
                      />
                    ))}
                  </View>
                </Pressable>
              );
              }}
            />
          ) : null}

          {chatSubview === "people" ? (
            <FlatList
              data={contacts}
              keyExtractor={(item) => item.employeeId}
              contentContainerStyle={styles.list}
              refreshControl={
                <RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />
              }
              ListEmptyComponent={<Text style={styles.empty}>No team members found.</Text>}
              renderItem={({ item }) => {
                const busy = openingUserId === item.userId;
                return (
                  <Pressable
                    style={styles.card}
                    disabled={busy}
                    onPress={() => void openContact(item)}
                  >
                    <Text style={styles.cardTitle}>
                      {busy ? "Opening…" : item.name}
                    </Text>
                    <Text style={styles.cardMeta}>
                      {item.employeeCode} · Tap to message
                    </Text>
                  </Pressable>
                );
              }}
            />
          ) : null}

          {chatSubview === "locations" ? (
            <FlatList
              data={locations}
              keyExtractor={(item) => item.id}
              contentContainerStyle={styles.list}
              refreshControl={
                <RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />
              }
              ListEmptyComponent={
                <Text style={styles.empty}>
                  No locations configured. Ask your admin to add worksites in Settings.
                </Text>
              }
              renderItem={({ item }) => {
                const busy = joiningLocationId === item.id;
                const existing = conversations.find(
                  (c) => c.type === "LOCATION" && c.locationId === item.id
                );
                return (
                  <Pressable
                    style={styles.card}
                    disabled={busy}
                    onPress={() => {
                      if (existing) {
                        openConversation(existing);
                        return;
                      }
                      void joinLocationChannel(item.id);
                    }}
                  >
                    <Text style={styles.cardTitle}>{item.name}</Text>
                    <Text style={styles.cardMeta}>
                      {busy
                        ? "Opening…"
                        : existing
                          ? "Open channel"
                          : "Join location channel"}
                    </Text>
                  </Pressable>
                );
              }}
            />
          ) : null}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.canvas,
  },
  tabs: {
    flexDirection: "row",
    marginHorizontal: 20,
    marginBottom: 12,
    backgroundColor: colors.white,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 4,
  },
  tab: {
    flex: 1,
    flexDirection: "row",
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  tabActive: {
    backgroundColor: colors.navy,
  },
  tabText: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.muted,
  },
  tabTextActive: {
    color: colors.white,
  },
  tabBadge: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 5,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.orange,
  },
  tabBadgeText: {
    color: colors.white,
    fontSize: 10,
    fontWeight: "700",
  },
  subTabs: {
    flexDirection: "row",
    marginHorizontal: 20,
    marginBottom: 10,
    gap: 8,
  },
  subTab: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: "center",
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
  },
  subTabActive: {
    borderColor: colors.orange,
    backgroundColor: "#fff8f3",
  },
  subTabText: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.muted,
  },
  subTabTextActive: {
    color: colors.navy,
  },
  error: {
    marginHorizontal: 20,
    marginBottom: 8,
    color: colors.danger,
    fontSize: 14,
  },
  list: {
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  empty: {
    textAlign: "center",
    color: colors.muted,
    marginTop: 40,
    fontSize: 15,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 10,
  },
  cardUnread: {
    borderColor: colors.orange,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  colorDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  colorPickerRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 10,
  },
  colorSwatch: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: colors.border,
  },
  colorSwatchDefault: {
    backgroundColor: colors.white,
  },
  colorSwatchActive: {
    borderWidth: 2,
    borderColor: colors.navy,
  },
  cardTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: "600",
    color: colors.navy,
  },
  cardTitleUnread: {
    fontWeight: "700",
  },
  newBadge: {
    backgroundColor: "#fff0e6",
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  newBadgeText: {
    fontSize: 10,
    fontWeight: "700",
    color: colors.orange,
  },
  cardMeta: {
    marginTop: 4,
    fontSize: 12,
    color: colors.muted,
  },
  timeMeta: {
    marginTop: 6,
    fontSize: 11,
    color: colors.muted,
  },
  preview: {
    marginTop: 8,
    fontSize: 14,
    color: colors.navy,
    lineHeight: 20,
  },
  commentHint: {
    marginTop: 10,
    fontSize: 12,
    fontWeight: "600",
    color: colors.orange,
  },
  createGroupBtn: {
    marginBottom: 10,
    backgroundColor: colors.white,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    borderStyle: "dashed",
    paddingVertical: 12,
    alignItems: "center",
  },
  createGroupText: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.navy,
  },
});
