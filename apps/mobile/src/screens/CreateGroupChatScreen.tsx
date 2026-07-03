import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { apiRequest } from "@/api/client";
import { colors } from "@/theme";
import type { ChatContact, Conversation } from "@/types/api";

type CreateGroupChatScreenProps = {
  token: string;
  tenantId: string;
  currentUserId: string;
  canLockMembership: boolean;
  onBack: () => void;
  onCreated: (conversation: Conversation) => void;
};

export function CreateGroupChatScreen({
  token,
  tenantId,
  currentUserId,
  canLockMembership,
  onBack,
  onCreated,
}: CreateGroupChatScreenProps) {
  const [contacts, setContacts] = useState<ChatContact[]>([]);
  const [groupName, setGroupName] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [membersLocked, setMembersLocked] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const list = await apiRequest<ChatContact[]>("/api/v1/communications/contacts", {
        token,
        tenantId,
      });
      setContacts(list.filter((row) => row.canMessage && row.userId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load team members.");
    }
  }, [token, tenantId]);

  useEffect(() => {
    void (async () => {
      setLoading(true);
      await load();
      setLoading(false);
    })();
  }, [load]);

  function toggleMember(userId: string) {
    setSelectedIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  }

  async function handleCreate() {
    if (!groupName.trim() || selectedIds.length === 0 || saving) return;

    setSaving(true);
    setError("");
    try {
      const conversation = await apiRequest<Conversation>(
        "/api/v1/communications/conversations",
        {
          method: "POST",
          token,
          tenantId,
          body: {
            kind: "group",
            name: groupName.trim(),
            memberUserIds: selectedIds.filter((id) => id !== currentUserId),
            ...(canLockMembership ? { membersLocked } : {}),
          },
        }
      );
      onCreated(conversation);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create group.");
    } finally {
      setSaving(false);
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
    <View style={styles.container}>
      <View style={styles.topBar}>
        <Pressable onPress={onBack} hitSlop={8}>
          <Text style={styles.back}>← Cancel</Text>
        </Pressable>
        <Text style={styles.title}>New group</Text>
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <View style={styles.form}>
        <Text style={styles.label}>Group name</Text>
        <TextInput
          style={styles.input}
          value={groupName}
          onChangeText={setGroupName}
          placeholder="e.g. Warehouse team"
        />
        {canLockMembership ? (
          <View style={styles.lockRow}>
            <View style={styles.lockText}>
              <Text style={styles.lockTitle}>Lock membership</Text>
              <Text style={styles.lockHint}>
                Only administrators and supervisors can add or remove members.
              </Text>
            </View>
            <Switch
              value={membersLocked}
              onValueChange={setMembersLocked}
              trackColor={{ true: colors.orange, false: colors.border }}
            />
          </View>
        ) : null}
      </View>

      <Text style={styles.label}>Members</Text>
      <FlatList
        data={contacts}
        keyExtractor={(item) => item.employeeId}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => {
          const userId = item.userId!;
          const selected = selectedIds.includes(userId);
          return (
            <Pressable
              style={[styles.row, selected && styles.rowSelected]}
              onPress={() => toggleMember(userId)}
            >
              <View style={[styles.checkbox, selected && styles.checkboxSelected]}>
                {selected ? <Text style={styles.checkmark}>✓</Text> : null}
              </View>
              <View style={styles.rowText}>
                <Text style={styles.rowTitle}>{item.name}</Text>
                <Text style={styles.rowMeta}>{item.employeeCode}</Text>
              </View>
            </Pressable>
          );
        }}
      />

      <View style={styles.footer}>
        <Pressable
          style={[
            styles.createBtn,
            (saving || !groupName.trim() || selectedIds.length === 0) && styles.createBtnDisabled,
          ]}
          disabled={saving || !groupName.trim() || selectedIds.length === 0}
          onPress={() => void handleCreate()}
        >
          <Text style={styles.createText}>{saving ? "Creating…" : "Create group"}</Text>
        </Pressable>
      </View>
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
  title: {
    flex: 1,
    fontSize: 17,
    fontWeight: "700",
    color: colors.navy,
  },
  error: {
    margin: 16,
    color: colors.danger,
    fontSize: 14,
  },
  form: {
    paddingHorizontal: 20,
    paddingTop: 16,
  },
  label: {
    marginHorizontal: 20,
    marginTop: 12,
    marginBottom: 8,
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
    color: colors.muted,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    backgroundColor: colors.white,
  },
  lockRow: {
    marginTop: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    padding: 12,
  },
  lockText: {
    flex: 1,
  },
  lockTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.navy,
  },
  lockHint: {
    marginTop: 4,
    fontSize: 12,
    color: colors.muted,
  },
  list: {
    paddingHorizontal: 20,
    paddingBottom: 100,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.white,
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  rowSelected: {
    borderColor: colors.orange,
    backgroundColor: "#fff8f3",
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxSelected: {
    borderColor: colors.orange,
    backgroundColor: colors.orange,
  },
  checkmark: {
    color: colors.white,
    fontSize: 12,
    fontWeight: "700",
  },
  rowText: {
    flex: 1,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: colors.navy,
  },
  rowMeta: {
    fontSize: 12,
    color: colors.muted,
    marginTop: 2,
  },
  footer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    padding: 16,
    backgroundColor: colors.white,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  createBtn: {
    backgroundColor: colors.orange,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: "center",
  },
  createBtnDisabled: {
    opacity: 0.5,
  },
  createText: {
    color: colors.white,
    fontWeight: "700",
    fontSize: 15,
  },
});
