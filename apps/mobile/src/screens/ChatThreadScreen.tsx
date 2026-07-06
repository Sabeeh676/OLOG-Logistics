import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { apiRequest } from "@/api/client";
import { CHAT_ACCENT_COLORS, chatAccentHex } from "@/constants/chat-colors";
import { usePolling } from "@/hooks/usePolling";
import { colors } from "@/theme";
import type { ChatMessage, Conversation } from "@/types/api";
import { formatTime } from "@/utils/dates";

type ChatThreadScreenProps = {
  conversationId: string;
  title: string;
  conversationType?: Conversation["type"];
  memberCount?: number;
  adminOnlyPost?: boolean;
  canPostMessage?: boolean;
  token: string;
  tenantId: string;
  onBack: () => void;
};

function threadSubtitle(
  type?: Conversation["type"],
  memberCount?: number,
  adminOnlyPost?: boolean
): string {
  if (type === "GROUP") {
    return [
      adminOnlyPost ? "Admin channel" : "Group",
      `${memberCount ?? 0} members`,
    ].join(" · ");
  }
  if (type === "LOCATION") {
    return "Location channel";
  }
  return "Direct message";
}

export function ChatThreadScreen({
  conversationId,
  title,
  conversationType,
  memberCount,
  adminOnlyPost,
  canPostMessage = true,
  token,
  tenantId,
  onBack,
}: ChatThreadScreenProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [accentColor, setAccentColor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const listRef = useRef<FlatList<ChatMessage>>(null);

  const markUnreadMessagesRead = useCallback(async (loaded: ChatMessage[]) => {
    const unread = loaded.filter(
      (message) => !message.isMine && !message.readByMe && !message.id.startsWith("temp-")
    );
    await Promise.all(
      unread.map((message) =>
        apiRequest(`/api/v1/communications/messages/${message.id}/read`, {
          method: "POST",
          token,
          tenantId,
        }).catch(() => undefined)
      )
    );
  }, [token, tenantId]);

  const load = useCallback(async () => {
    setError("");
    try {
      const [data, conversation] = await Promise.all([
        apiRequest<ChatMessage[]>(
          `/api/v1/communications/messages?conversationId=${encodeURIComponent(conversationId)}`,
          { token, tenantId }
        ),
        apiRequest<Conversation>(
          `/api/v1/communications/conversations/${conversationId}`,
          { token, tenantId }
        ),
      ]);
      setMessages(data);
      setAccentColor(conversation.accentColor);
      void markUnreadMessagesRead(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load messages.");
    }
  }, [conversationId, markUnreadMessagesRead, token, tenantId]);

  async function updateAccentColor(next: string | null) {
    try {
      const updated = await apiRequest<Conversation>(
        `/api/v1/communications/conversations/${conversationId}`,
        {
          method: "PATCH",
          token,
          tenantId,
          body: { accentColor: next },
        }
      );
      setAccentColor(updated.accentColor);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update chat color.");
    }
  }

  useEffect(() => {
    void (async () => {
      setLoading(true);
      await load();
      setLoading(false);
    })();
  }, [load]);

  usePolling(load, 4000, !loading);

  useEffect(() => {
    if (messages.length > 0) {
      setTimeout(() => listRef.current?.scrollToEnd({ animated: false }), 50);
    }
  }, [messages.length]);

  async function handleSend() {
    const content = draft.trim();
    if (!content || sending) return;

    setSending(true);
    setDraft("");
    try {
      const created = await apiRequest<ChatMessage>(
        "/api/v1/communications/messages",
        {
          method: "POST",
          token,
          tenantId,
          body: { conversationId, content },
        }
      );
      setMessages((prev) => [...prev, created]);
    } catch (err) {
      setDraft(content);
      setError(err instanceof Error ? err.message : "Failed to send message.");
    } finally {
      setSending(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.orange} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={Platform.OS === "ios" ? 88 : 0}
    >
      <View
        style={[
          styles.topBar,
          chatAccentHex(accentColor)
            ? { borderBottomColor: chatAccentHex(accentColor), borderBottomWidth: 3 }
            : null,
        ]}
      >
        <Pressable onPress={onBack} hitSlop={8}>
          <Text style={styles.back}>← Back</Text>
        </Pressable>
        <View style={styles.titleBlock}>
          <Text style={styles.title} numberOfLines={1}>
            {title}
          </Text>
          <Text style={styles.subtitle}>
            {threadSubtitle(conversationType, memberCount, adminOnlyPost)}
          </Text>
        </View>
      </View>

      <View style={styles.colorPickerRow}>
        <Pressable
          style={[styles.colorSwatch, styles.colorSwatchDefault]}
          onPress={() => void updateAccentColor(null)}
        />
        {CHAT_ACCENT_COLORS.map((color) => (
          <Pressable
            key={color.slug}
            style={[
              styles.colorSwatch,
              { backgroundColor: color.hex },
              accentColor === color.slug && styles.colorSwatchActive,
            ]}
            onPress={() => void updateAccentColor(color.slug)}
          />
        ))}
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <View
            style={[
              styles.bubble,
              item.isMine ? styles.bubbleMine : styles.bubbleTheirs,
            ]}
          >
            {!item.isMine ? (
              <Text style={styles.sender}>{item.senderName}</Text>
            ) : null}
            <Text
              style={[
                styles.bubbleText,
                item.isMine ? styles.bubbleTextMine : styles.bubbleTextTheirs,
              ]}
            >
              {item.content}
            </Text>
            <View style={styles.metaRow}>
              <Text
                style={[
                  styles.time,
                  item.isMine ? styles.timeMine : styles.timeTheirs,
                ]}
              >
                {formatTime(item.createdAt)}
              </Text>
              {item.isMine && item.recipientCount > 0 ? (
                <Text style={styles.readReceipt}>
                  Read {item.readByOthersCount}/{item.recipientCount}
                </Text>
              ) : null}
            </View>
          </View>
        )}
      />

      <View style={styles.composer}>
        <TextInput
          style={styles.input}
          value={draft}
          onChangeText={setDraft}
          placeholder={
            canPostMessage
              ? "Type a message…"
              : "Only administrators can post in this channel"
          }
          editable={canPostMessage}
          multiline
        />
        <Pressable
          style={[
            styles.sendBtn,
            (sending || !canPostMessage) && styles.sendBtnDisabled,
          ]}
          disabled={sending || !draft.trim() || !canPostMessage}
          onPress={() => void handleSend()}
        >
          <Text style={styles.sendText}>Send</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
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
  },
  topBar: {
    paddingTop: 56,
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  back: {
    color: colors.orange,
    fontWeight: "600",
    fontSize: 15,
  },
  titleBlock: {
    flex: 1,
  },
  title: {
    fontSize: 17,
    fontWeight: "700",
    color: colors.navy,
  },
  subtitle: {
    marginTop: 2,
    fontSize: 11,
    color: colors.muted,
  },
  colorPickerRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  colorSwatch: {
    width: 24,
    height: 24,
    borderRadius: 12,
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
  error: {
    margin: 12,
    color: colors.danger,
    fontSize: 14,
  },
  list: {
    padding: 16,
    paddingBottom: 8,
  },
  bubble: {
    maxWidth: "82%",
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
  },
  bubbleMine: {
    alignSelf: "flex-end",
    backgroundColor: colors.navy,
  },
  bubbleTheirs: {
    alignSelf: "flex-start",
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sender: {
    fontSize: 11,
    fontWeight: "600",
    color: colors.muted,
    marginBottom: 4,
  },
  bubbleText: {
    fontSize: 15,
    lineHeight: 20,
  },
  bubbleTextMine: {
    color: colors.white,
  },
  bubbleTextTheirs: {
    color: colors.navy,
  },
  metaRow: {
    marginTop: 6,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  time: {
    fontSize: 10,
  },
  timeMine: {
    color: "rgba(255,255,255,0.7)",
  },
  timeTheirs: {
    color: colors.muted,
  },
  readReceipt: {
    fontSize: 10,
    color: "rgba(255,255,255,0.7)",
  },
  composer: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
    padding: 12,
    backgroundColor: colors.white,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  input: {
    flex: 1,
    minHeight: 40,
    maxHeight: 100,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 15,
    backgroundColor: colors.canvas,
  },
  sendBtn: {
    backgroundColor: colors.orange,
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  sendBtnDisabled: {
    opacity: 0.5,
  },
  sendText: {
    color: colors.white,
    fontWeight: "700",
    fontSize: 14,
  },
});
