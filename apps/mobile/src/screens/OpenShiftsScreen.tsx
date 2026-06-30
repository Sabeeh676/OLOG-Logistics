import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { apiRequest } from "@/api/client";
import { ScreenHeader } from "@/components/ScreenHeader";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { colors, layout, spacing } from "@/theme";
import type { OpenShift } from "@/types/api";
import { formatShiftRange } from "@/utils/dates";

type OpenShiftsScreenProps = {
  token: string;
  tenantId: string;
};

const CLAIM_LABELS: Record<string, string> = {
  PENDING: "Claim pending",
  APPROVED: "Claim approved",
  REJECTED: "Claim rejected",
};

export function OpenShiftsScreen({ token, tenantId }: OpenShiftsScreenProps) {
  const [shifts, setShifts] = useState<OpenShift[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const data = await apiRequest<OpenShift[]>(
        "/api/v1/shift-marketplace/open-shifts",
        { token, tenantId }
      );
      setShifts(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load open shifts.");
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

  async function handleClaim(shift: OpenShift) {
    if (shift.myClaimStatus) return;

    Alert.alert(
      "Claim shift",
      `Request this open shift?\n\n${formatShiftRange(shift.startTime, shift.endTime)}`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Claim",
          onPress: () => {
            void (async () => {
              setClaimingId(shift.id);
              try {
                await apiRequest("/api/v1/shift-marketplace/open-shifts", {
                  method: "POST",
                  token,
                  tenantId,
                  body: { shiftId: shift.id },
                });
                await load();
                Alert.alert(
                  "Submitted",
                  "Your claim is pending supervisor approval."
                );
              } catch (err) {
                Alert.alert(
                  "Could not claim",
                  err instanceof Error ? err.message : "Request failed."
                );
              } finally {
                setClaimingId(null);
              }
            })();
          },
        },
      ]
    );
  }

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.orange} />
      </View>
    );
  }

  return (
    <View style={layout.screen}>
      <ScreenHeader
        title="Open Shifts"
        subtitle="Claim extra shifts when you're available"
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <FlatList
        data={shifts}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />
        }
        ListEmptyComponent={
          <Text style={styles.empty}>No open shifts right now.</Text>
        }
        renderItem={({ item }) => {
          const claimed = Boolean(item.myClaimStatus);
          const busy = claimingId === item.id;

          return (
            <Card accent="navy" style={styles.card}>
              <Text style={styles.cardTitle}>
                {formatShiftRange(item.startTime, item.endTime)}
              </Text>
              <Text style={styles.cardMeta}>
                {item.location ?? "No location"} · {item.claimCount} claim
                {item.claimCount === 1 ? "" : "s"}
              </Text>
              {item.notes ? (
                <Text style={styles.notes}>{item.notes}</Text>
              ) : null}

              {claimed ? (
                <Badge
                  label={CLAIM_LABELS[item.myClaimStatus!] ?? item.myClaimStatus!}
                  tone="orange"
                />
              ) : (
                <Button
                  label={busy ? "Submitting…" : "Claim shift"}
                  onPress={() => void handleClaim(item)}
                  loading={busy}
                  style={styles.claimBtn}
                />
              )}
            </Card>
          );
        }}
      />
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
  error: {
    marginHorizontal: 20,
    marginBottom: 8,
    color: colors.danger,
    fontSize: 14,
  },
  list: {
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xxxl,
    gap: spacing.md,
  },
  empty: {
    textAlign: "center",
    color: colors.muted,
    marginTop: 40,
    fontSize: 15,
  },
  card: {
    marginBottom: spacing.md,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: colors.navy,
  },
  cardMeta: {
    marginTop: 6,
    fontSize: 14,
    color: colors.muted,
  },
  notes: {
    marginTop: spacing.sm,
    fontSize: 13,
    color: colors.navy,
    lineHeight: 18,
  },
  claimBtn: {
    marginTop: spacing.md,
  },
});
