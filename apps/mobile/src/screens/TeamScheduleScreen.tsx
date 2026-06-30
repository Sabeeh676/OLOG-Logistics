import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { apiRequest } from "@/api/client";
import { ScreenHeader } from "@/components/ScreenHeader";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { colors, layout, spacing } from "@/theme";
import type { TeamScheduleResponse, TeamScheduleShift } from "@/types/api";
import { formatDateKey, formatShiftRange } from "@/utils/dates";

type TeamScheduleScreenProps = {
  token: string;
  tenantId: string;
  onBack?: () => void;
};

function getSundayWeekStart(date: Date): Date {
  const start = new Date(date);
  const day = start.getDay();
  start.setDate(start.getDate() - day);
  start.setHours(0, 0, 0, 0);
  return start;
}

function formatEmployeeName(shift: TeamScheduleShift): string {
  if (!shift.employee) return "Unassigned";
  return `${shift.employee.firstName} ${shift.employee.lastName}`.trim();
}

export function TeamScheduleScreen({
  token,
  tenantId,
  onBack,
}: TeamScheduleScreenProps) {
  const [weekStart, setWeekStart] = useState(() => getSundayWeekStart(new Date()));
  const [data, setData] = useState<TeamScheduleResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const response = await apiRequest<TeamScheduleResponse>(
        `/api/v1/mobile/team-schedule?weekStart=${encodeURIComponent(weekStart.toISOString())}`,
        { token, tenantId }
      );
      setData(response);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load team schedule.");
    }
  }, [token, tenantId, weekStart]);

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

  const weekLabel = useMemo(() => {
    const end = new Date(weekStart);
    end.setDate(end.getDate() + 6);
    return `${formatDateKey(weekStart.toISOString())} – ${formatDateKey(end.toISOString())}`;
  }, [weekStart]);

  function changeWeek(offsetDays: number) {
    setWeekStart((current) => {
      const next = new Date(current);
      next.setDate(next.getDate() + offsetDays);
      return next;
    });
  }

  function assignEmployee(shift: TeamScheduleShift) {
    const employees = data?.employees ?? [];
    if (employees.length === 0) {
      Alert.alert("No employees", "No schedulable employees found.");
      return;
    }

    Alert.alert(
      "Assign shift",
      formatShiftRange(shift.startTime, shift.endTime),
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Unassign",
          style: "destructive",
          onPress: () => {
            void patchShift(shift.id, null);
          },
        },
        ...employees.map((employee) => ({
          text: employee.label,
          onPress: () => {
            void patchShift(shift.id, employee.id);
          },
        })),
      ],
      { cancelable: true }
    );
  }

  async function patchShift(shiftId: string, assignedEmployeeId: string | null) {
    try {
      await apiRequest(`/api/v1/shifts/${shiftId}`, {
        method: "PATCH",
        token,
        tenantId,
        body: { assignedEmployeeId },
      });
      await load();
    } catch (err) {
      Alert.alert(
        "Could not update shift",
        err instanceof Error ? err.message : "Request failed."
      );
    }
  }

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.orange} />
      </View>
    );
  }

  const shifts = data?.shifts ?? [];

  return (
    <View style={layout.screen}>
      <ScreenHeader
        title="Team schedule"
        subtitle="Payday week (Sun–Sat)"
        right={
          onBack ? (
            <Pressable onPress={onBack} style={styles.backBtn}>
              <Text style={styles.backText}>Back</Text>
            </Pressable>
          ) : undefined
        }
      />

      <View style={styles.weekNav}>
        <Button label="← Prev" variant="outline" onPress={() => changeWeek(-7)} />
        <Text style={styles.weekLabel}>{weekLabel}</Text>
        <Button label="Next →" variant="outline" onPress={() => changeWeek(7)} />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />
        }
      >
        {error ? <Text style={styles.error}>{error}</Text> : null}

        {shifts.length === 0 ? (
          <Text style={styles.empty}>No shifts scheduled this week.</Text>
        ) : (
          shifts.map((shift) => (
            <Pressable key={shift.id} onPress={() => assignEmployee(shift)}>
              <Card accent="orange" style={styles.shiftCard}>
                <Text style={styles.shiftTime}>
                  {formatShiftRange(shift.startTime, shift.endTime)}
                </Text>
                <Text style={styles.shiftEmployee}>{formatEmployeeName(shift)}</Text>
                <Text style={styles.shiftMeta}>
                  {shift.location ?? "No location"} · {shift.status}
                </Text>
                <Text style={styles.tapHint}>Tap to assign or reassign</Text>
              </Card>
            </Pressable>
          ))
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
  weekNav: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
    marginBottom: spacing.md,
  },
  weekLabel: {
    flex: 1,
    textAlign: "center",
    fontSize: 13,
    fontWeight: "600",
    color: colors.navy,
  },
  content: {
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xxxl,
    gap: spacing.sm,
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
    fontSize: 14,
    marginBottom: spacing.sm,
  },
  empty: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
  },
  shiftCard: {
    marginBottom: spacing.sm,
  },
  shiftTime: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.navy,
  },
  shiftEmployee: {
    marginTop: 4,
    fontSize: 14,
    color: colors.navy,
  },
  shiftMeta: {
    marginTop: 4,
    fontSize: 13,
    color: colors.muted,
  },
  tapHint: {
    marginTop: spacing.sm,
    fontSize: 12,
    color: colors.orange,
    fontWeight: "600",
  },
});
