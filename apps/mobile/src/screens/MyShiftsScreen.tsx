import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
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
import type { DriverShift, MyShiftsResponse, SessionUser } from "@/types/api";
import { formatShiftRange } from "@/utils/dates";

type MyShiftsScreenProps = {
  token: string;
  tenantId: string;
  user: SessionUser;
  onOpenShift: (shift: DriverShift) => void;
  onOpenShiftSwap: () => void;
  onOpenTeamSchedule: () => void;
  onOpenRoster: () => void;
};

export function MyShiftsScreen({
  token,
  tenantId,
  user,
  onOpenShift,
  onOpenShiftSwap,
  onOpenTeamSchedule,
  onOpenRoster,
}: MyShiftsScreenProps) {
  const [shifts, setShifts] = useState<DriverShift[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const loadShifts = useCallback(async () => {
    setError("");
    try {
      const data = await apiRequest<MyShiftsResponse>("/api/v1/shifts/my-shifts", {
        token,
        tenantId,
      });
      setShifts(data.shifts);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load shifts.");
    }
  }, [token, tenantId]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await loadShifts();
    setRefreshing(false);
  }, [loadShifts]);

  const initialLoad = useCallback(async () => {
    setLoading(true);
    await loadShifts();
    setLoading(false);
  }, [loadShifts]);

  useEffect(() => {
    void initialLoad();
  }, [initialLoad]);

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
        title="My Shifts"
        subtitle={`${user.name} · ${user.tenantName ?? "Your company"}`}
      />

      <View style={styles.swapAction}>
        <Button
          label="My roster"
          variant="outline"
          onPress={onOpenRoster}
        />
        <Button
          label="Team schedule"
          variant="outline"
          onPress={onOpenTeamSchedule}
        />
        <Button
          label="Request shift swap"
          variant="outline"
          onPress={onOpenShiftSwap}
        />
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <FlatList
        data={shifts}
        keyExtractor={(item) => item.id}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void refresh()}
            tintColor={colors.orange}
          />
        }
        contentContainerStyle={[
          styles.list,
          shifts.length === 0 && styles.emptyList,
        ]}
        ListEmptyComponent={
          <Text style={styles.emptyText}>No assigned shifts yet.</Text>
        }
        renderItem={({ item }) => (
          <Card accent="orange" onPress={() => onOpenShift(item)} style={styles.shiftCard}>
            <Text style={styles.depotName}>
              {item.depotName ?? item.location ?? "Depot"}
            </Text>
            {item.depotAddress ? (
              <Text style={styles.depotAddress}>{item.depotAddress}</Text>
            ) : null}
            <Text style={styles.shiftTime}>
              {formatShiftRange(item.startTime, item.endTime)}
            </Text>
            <View style={styles.badgeRow}>
              <Badge label={item.status} tone="orange" />
            </View>
          </Card>
        )}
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
    marginHorizontal: spacing.xl,
    marginBottom: spacing.md,
    color: colors.danger,
    fontSize: 14,
  },
  swapAction: {
    paddingHorizontal: spacing.xl,
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  list: {
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xxxl,
    gap: spacing.md,
  },
  emptyList: {
    flexGrow: 1,
    justifyContent: "center",
  },
  shiftCard: {
    marginBottom: spacing.md,
  },
  depotName: {
    fontSize: 18,
    fontWeight: "700",
    color: colors.navy,
  },
  depotAddress: {
    marginTop: spacing.xs,
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
  },
  shiftTime: {
    marginTop: spacing.md,
    fontSize: 15,
    color: colors.navy,
    fontWeight: "500",
  },
  badgeRow: {
    marginTop: spacing.md,
  },
  emptyText: {
    textAlign: "center",
    color: colors.muted,
    fontSize: 16,
  },
});
