import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { apiRequest } from "@/api/client";
import { colors } from "@/theme";
import type { Announcement, AnnouncementComment } from "@/types/api";
import { formatDate, formatTime } from "@/utils/dates";

type AnnouncementDetailScreenProps = {
  announcementId: string;
  token: string;
  tenantId: string;
  onBack: () => void;
};

export function AnnouncementDetailScreen({
  announcementId,
  token,
  tenantId,
  onBack,
}: AnnouncementDetailScreenProps) {
  const [announcement, setAnnouncement] = useState<Announcement | null>(null);
  const [comments, setComments] = useState<AnnouncementComment[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const announcements = await apiRequest<Announcement[]>(
        "/api/v1/communications/announcements",
        { token, tenantId }
      );

      const found = announcements.find((row) => row.id === announcementId) ?? null;
      setAnnouncement(found);

      if (found?.commentsEnabled !== false) {
        const loadedComments = await apiRequest<AnnouncementComment[]>(
          `/api/v1/communications/announcements/${announcementId}/comments`,
          { token, tenantId }
        );
        setComments(loadedComments);
      } else {
        setComments([]);
      }

      if (found && !found.readByMe) {
        await apiRequest(`/api/v1/communications/announcements/${announcementId}/read`, {
          method: "POST",
          token,
          tenantId,
        });
        setAnnouncement({ ...found, readByMe: true });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load announcement.");
    }
  }, [announcementId, token, tenantId]);

  useEffect(() => {
    void (async () => {
      setLoading(true);
      await load();
      setLoading(false);
    })();
  }, [load]);

  async function postComment() {
    const content = draft.trim();
    if (!content || sending) return;

    setSending(true);
    try {
      const created = await apiRequest<AnnouncementComment>(
        `/api/v1/communications/announcements/${announcementId}/comments`,
        {
          method: "POST",
          token,
          tenantId,
          body: { content },
        }
      );
      setComments((prev) => [...prev, created]);
      setDraft("");
      setAnnouncement((prev) =>
        prev ? { ...prev, commentCount: prev.commentCount + 1 } : prev
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to post comment.");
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

  if (!announcement) {
    return (
      <View style={styles.container}>
        <View style={styles.topBar}>
          <Pressable onPress={onBack} hitSlop={8}>
            <Text style={styles.back}>← Back</Text>
          </Pressable>
        </View>
        <Text style={styles.error}>Announcement not found.</Text>
      </View>
    );
  }

  const isNotice = announcement.commentsEnabled === false;

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={styles.topBar}>
        <Pressable onPress={onBack} hitSlop={8}>
          <Text style={styles.back}>← Back</Text>
        </Pressable>
        <Text style={styles.topTitle} numberOfLines={1}>
          {isNotice ? "Notice" : "News"}
        </Text>
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {error ? <Text style={styles.error}>{error}</Text> : null}

        <View style={[styles.card, !announcement.readByMe && styles.cardUnread]}>
          {isNotice ? (
            <View style={styles.noticeBadge}>
              <Text style={styles.noticeBadgeText}>Read-only notice</Text>
            </View>
          ) : null}
          <Text style={styles.title}>{announcement.title}</Text>
          <Text style={styles.meta}>
            {announcement.authorName} · {formatDate(announcement.publishedAt)}
          </Text>
          <Text style={styles.body}>{announcement.content}</Text>
        </View>

        {isNotice ? (
          <Text style={styles.noticeHint}>
            This notice is for information only. Replies are not available.
          </Text>
        ) : (
          <>
            <Text style={styles.sectionTitle}>
              Comments ({announcement.commentCount})
            </Text>

            {comments.length === 0 ? (
              <Text style={styles.emptyComments}>
                No comments yet. Be the first to reply.
              </Text>
            ) : (
              comments.map((comment) => (
                <View key={comment.id} style={styles.commentCard}>
                  <Text style={styles.commentAuthor}>{comment.authorName}</Text>
                  <Text style={styles.commentBody}>{comment.content}</Text>
                  <Text style={styles.commentTime}>{formatTime(comment.createdAt)}</Text>
                </View>
              ))
            )}
          </>
        )}
      </ScrollView>

      {!isNotice ? (
        <View style={styles.composer}>
          <TextInput
            style={styles.input}
            value={draft}
            onChangeText={setDraft}
            placeholder="Add a comment…"
            multiline
          />
          <Pressable
            style={[styles.sendBtn, sending && styles.sendBtnDisabled]}
            disabled={sending || !draft.trim()}
            onPress={() => void postComment()}
          >
            <Text style={styles.sendText}>Reply</Text>
          </Pressable>
        </View>
      ) : null}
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
    backgroundColor: colors.canvas,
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
  topTitle: {
    flex: 1,
    fontSize: 17,
    fontWeight: "700",
    color: colors.navy,
  },
  scroll: {
    padding: 20,
    paddingBottom: 24,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 20,
  },
  cardUnread: {
    borderColor: colors.orange,
  },
  title: {
    fontSize: 18,
    fontWeight: "700",
    color: colors.navy,
  },
  meta: {
    marginTop: 6,
    fontSize: 12,
    color: colors.muted,
  },
  body: {
    marginTop: 12,
    fontSize: 15,
    lineHeight: 22,
    color: colors.navy,
  },
  noticeBadge: {
    alignSelf: "flex-start",
    backgroundColor: colors.orangeLight,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginBottom: 10,
  },
  noticeBadgeText: {
    fontSize: 11,
    fontWeight: "700",
    color: colors.orange,
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  noticeHint: {
    fontSize: 14,
    lineHeight: 20,
    color: colors.muted,
    fontStyle: "italic",
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    color: colors.muted,
    marginBottom: 10,
  },
  emptyComments: {
    fontSize: 14,
    color: colors.muted,
    marginBottom: 12,
  },
  commentCard: {
    backgroundColor: colors.white,
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 8,
  },
  commentAuthor: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.navy,
  },
  commentBody: {
    marginTop: 4,
    fontSize: 14,
    color: colors.navy,
    lineHeight: 20,
  },
  commentTime: {
    marginTop: 6,
    fontSize: 10,
    color: colors.muted,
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
    backgroundColor: colors.navy,
    borderRadius: 10,
    paddingHorizontal: 14,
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
  error: {
    marginBottom: 12,
    color: colors.danger,
    fontSize: 14,
  },
});
