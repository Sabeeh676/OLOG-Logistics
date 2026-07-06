import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { apiRequest } from "@/api/client";
import { ScreenHeader } from "@/components/ScreenHeader";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { colors, layout, spacing } from "@/theme";
import type { ShiftSwapOptionsResponse, ShiftSwapRecord } from "@/types/api";
import { SHIFT_SWAP_STATUS_LABELS } from "@/types/api";
import { formatDate, formatShiftRange } from "@/utils/dates";

type ShiftSwapScreenProps = {
  token: string;
  tenantId: string;
  initialTargetShiftId?: string;
  initialMyShiftId?: string;
  onBack?: () => void;
};

function formatPersonName(person: { firstName: string; lastName: string }): string {
  return `${person.firstName} ${person.lastName}`.trim();
}

function swapStatusTone(
  status: string
): "orange" | "success" | "danger" | "muted" {
  switch (status) {
    case "APPROVED":
      return "success";
    case "REJECTED":
    case "CANCELLED":
      return "danger";
    case "PENDING_APPROVAL":
    case "REQUESTED":
      return "orange";
    default:
      return "muted";
  }
}

function SwapHistoryCard({ swap }: { swap: ShiftSwapRecord }) {
  const targetLabel = swap.targetShift
    ? formatShiftRange(swap.targetShift.startTime, swap.targetShift.endTime)
    : "No target shift";

  return (
    <Card accent="navy" style={styles.historyCard}>
      <View style={styles.historyHeader}>
        <Badge
          label={SHIFT_SWAP_STATUS_LABELS[swap.status] ?? swap.status}
          tone={swapStatusTone(swap.status)}
        />
        <Text style={styles.historyDate}>{formatDate(swap.createdAt)}</Text>
      </View>
      <Text style={styles.historyLine}>
        Your shift: {formatShiftRange(swap.requesterShift.startTime, swap.requesterShift.endTime)}
      </Text>
      <Text style={styles.historyMeta}>
        With: {swap.targetEmployee ? formatPersonName(swap.targetEmployee) : "—"}
      </Text>
      <Text style={styles.historyMeta}>Their shift: {targetLabel}</Text>
      {swap.notes ? <Text style={styles.historyNotes}>{swap.notes}</Text> : null}
    </Card>
  );
}

export function ShiftSwapScreen({
  token,
  tenantId,
  initialTargetShiftId,
  initialMyShiftId,
  onBack,
}: ShiftSwapScreenProps) {
  const [options, setOptions] = useState<ShiftSwapOptionsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [selectedMyShiftId, setSelectedMyShiftId] = useState("");
  const [selectedTargetShiftId, setSelectedTargetShiftId] = useState("");
  const [notes, setNotes] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const data = await apiRequest<ShiftSwapOptionsResponse>(
        "/api/v1/shift-marketplace/swap-options",
        { token, tenantId }
      );
      setOptions(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load shift swap options.");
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

  useEffect(() => {
    if (initialMyShiftId) {
      setSelectedMyShiftId(initialMyShiftId);
    }
  }, [initialMyShiftId]);

  useEffect(() => {
    if (initialTargetShiftId && options?.teamShifts.some((s) => s.id === initialTargetShiftId)) {
      setSelectedTargetShiftId(initialTargetShiftId);
    }
  }, [initialTargetShiftId, options]);

  const selectedMyShift = useMemo(
    () => options?.myShifts.find((shift) => shift.id === selectedMyShiftId),
    [options, selectedMyShiftId]
  );

  const selectedTargetShift = useMemo(
    () => options?.teamShifts.find((shift) => shift.id === selectedTargetShiftId),
    [options, selectedTargetShiftId]
  );

  async function handleSubmit() {
    if (!selectedMyShiftId || !selectedTargetShiftId) {
      Alert.alert("Select shifts", "Choose your shift and a colleague's shift to swap.");
      return;
    }

    const summary = [
      `Your shift:\n${formatShiftRange(selectedMyShift!.startTime, selectedMyShift!.endTime)}`,
      `\nSwap with ${formatPersonName(selectedTargetShift!.employee)}:\n${formatShiftRange(
        selectedTargetShift!.startTime,
        selectedTargetShift!.endTime
      )}`,
      "\n\nSupervisor approval is required. Swaps are blocked if they would put either employee over 40 hours in the payday week.",
    ].join("");

    Alert.alert("Submit shift swap?", summary, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Submit",
        onPress: () => {
          void (async () => {
            setSubmitting(true);
            try {
              await apiRequest("/api/v1/shift-marketplace/swaps", {
                method: "POST",
                token,
                tenantId,
                body: {
                  requesterShiftId: selectedMyShiftId,
                  targetShiftId: selectedTargetShiftId,
                  notes: notes.trim() || undefined,
                },
              });
              setSelectedMyShiftId("");
              setSelectedTargetShiftId("");
              setNotes("");
              await load();
              Alert.alert(
                "Submitted",
                "Your swap request is pending supervisor approval."
              );
            } catch (err) {
              Alert.alert(
                "Could not submit",
                err instanceof Error ? err.message : "Request failed."
              );
            } finally {
              setSubmitting(false);
            }
          })();
        },
      },
    ]);
  }

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.orange} />
      </View>
    );
  }

  const myShifts = options?.myShifts ?? [];
  const teamShifts = options?.teamShifts ?? [];
  const mySwaps = options?.mySwaps ?? [];

  return (
    <View style={layout.screen}>
      <ScreenHeader
        title="Shift Swap"
        subtitle="Trade a scheduled shift with a colleague"
        right={
          onBack ? (
            <Pressable onPress={onBack} style={styles.backBtn}>
              <Text style={styles.backText}>Back</Text>
            </Pressable>
          ) : undefined
        }
      />

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />
        }
      >
        {error ? <Text style={styles.error}>{error}</Text> : null}

        <Text style={styles.sectionTitle}>1. Your shift</Text>
        {myShifts.length === 0 ? (
          <Text style={styles.emptyHint}>No upcoming assigned shifts to swap.</Text>
        ) : (
          myShifts.map((shift) => {
            const selected = selectedMyShiftId === shift.id;
            return (
              <Pressable
                key={shift.id}
                onPress={() => setSelectedMyShiftId(shift.id)}
              >
                <Card
                  accent={selected ? "orange" : "navy"}
                  style={[styles.optionCard, selected && styles.optionCardSelected]}
                >
                  <Text style={styles.optionTitle}>
                    {shift.depotName ?? shift.location ?? "Shift"}
                  </Text>
                  <Text style={styles.optionMeta}>
                    {formatShiftRange(shift.startTime, shift.endTime)}
                  </Text>
                </Card>
              </Pressable>
            );
          })
        )}

        <Text style={styles.sectionTitle}>2. Swap with</Text>
        {teamShifts.length === 0 ? (
          <Text style={styles.emptyHint}>No colleague shifts available to swap with.</Text>
        ) : (
          teamShifts.map((shift) => {
            const selected = selectedTargetShiftId === shift.id;
            return (
              <Pressable
                key={shift.id}
                onPress={() => setSelectedTargetShiftId(shift.id)}
              >
                <Card
                  accent={selected ? "orange" : "navy"}
                  style={[styles.optionCard, selected && styles.optionCardSelected]}
                >
                  <Text style={styles.optionTitle}>{formatPersonName(shift.employee)}</Text>
                  <Text style={styles.optionMeta}>
                    {formatShiftRange(shift.startTime, shift.endTime)}
                  </Text>
                  {shift.location ? (
                    <Text style={styles.optionLocation}>{shift.location}</Text>
                  ) : null}
                </Card>
              </Pressable>
            );
          })
        )}

        <Text style={styles.sectionTitle}>Notes (optional)</Text>
        <TextInput
          value={notes}
          onChangeText={setNotes}
          placeholder="Reason for swap request…"
          multiline
          style={styles.notesInput}
        />

        <Button
          label={submitting ? "Submitting…" : "Submit swap request"}
          onPress={() => void handleSubmit()}
          loading={submitting}
          disabled={!selectedMyShiftId || !selectedTargetShiftId || submitting}
          style={styles.submitBtn}
        />

        <Text style={[styles.sectionTitle, styles.historyTitle]}>Your swap requests</Text>
        {mySwaps.length === 0 ? (
          <Text style={styles.emptyHint}>No swap requests yet.</Text>
        ) : (
          mySwaps.map((swap) => <SwapHistoryCard key={swap.id} swap={swap} />)
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.canvas,
  },
  content: {
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xxxl,
  },
  backBtn: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  backText: {
    color: colors.white,
    fontWeight: "600",
    fontSize: 15,
  },
  error: {
    color: colors.danger,
    marginBottom: spacing.md,
    fontSize: 14,
  },
  sectionTitle: {
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
    fontSize: 16,
    fontWeight: "700",
    color: colors.navy,
  },
  historyTitle: {
    marginTop: spacing.xxl,
  },
  emptyHint: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
    marginBottom: spacing.sm,
  },
  optionCard: {
    marginBottom: spacing.sm,
  },
  optionCardSelected: {
    borderWidth: 2,
    borderColor: colors.orange,
  },
  optionTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: colors.navy,
  },
  optionMeta: {
    marginTop: 4,
    fontSize: 14,
    color: colors.navy,
  },
  optionLocation: {
    marginTop: 4,
    fontSize: 13,
    color: colors.muted,
  },
  notesInput: {
    minHeight: 88,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: spacing.md,
    fontSize: 15,
    color: colors.navy,
    backgroundColor: colors.white,
    textAlignVertical: "top",
  },
  submitBtn: {
    marginTop: spacing.lg,
  },
  historyCard: {
    marginBottom: spacing.md,
  },
  historyHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  historyDate: {
    fontSize: 12,
    color: colors.muted,
  },
  historyLine: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.navy,
  },
  historyMeta: {
    marginTop: 4,
    fontSize: 13,
    color: colors.muted,
  },
  historyNotes: {
    marginTop: spacing.sm,
    fontSize: 13,
    color: colors.navy,
    lineHeight: 18,
  },
});
