import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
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
import type { SwapCandidateShift } from "@/types/api";
import { formatDate, formatShiftRange } from "@/utils/dates";

type EmployeeTeamScheduleResponse = {
  weekStart: string;
  employeeId: string;
  shifts: SwapCandidateShift[];
};

type EmployeeTeamScheduleScreenProps = {
  token: string;
  tenantId: string;
  onBack?: () => void;
  onRequestSwap: (targetShiftId: string) => void;
};

function formatPersonName(person: { firstName: string; lastName: string }): string {
  return `${person.firstName} ${person.lastName}`.trim();
}

function getWeekStart(date: Date): Date {
  const start = new Date(date);
  const day = start.getDay();
  start.setDate(start.getDate() - day);
  start.setHours(0, 0, 0, 0);
  return start;
}

function getWeekDays(anchor: Date): Date[] {
  const weekStart = getWeekStart(anchor);
  return Array.from({ length: 7 }, (_, index) => {
    const day = new Date(weekStart);
    day.setDate(weekStart.getDate() + index);
    return day;
  });
}

function isSameCalendarDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function EmployeeTeamScheduleScreen({
  token,
  tenantId,
  onBack,
  onRequestSwap,
}: EmployeeTeamScheduleScreenProps) {
  const [weekAnchor, setWeekAnchor] = useState(() => new Date());
  const [data, setData] = useState<EmployeeTeamScheduleResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const weekStart = useMemo(() => getWeekStart(weekAnchor), [weekAnchor]);
  const weekDays = useMemo(() => getWeekDays(weekAnchor), [weekAnchor]);

  const load = useCallback(async () => {
    setError("");
    try {
      const response = await apiRequest<EmployeeTeamScheduleResponse>(
        `/api/v1/shifts/team-schedule?weekStart=${encodeURIComponent(weekStart.toISOString())}`,
        { token, tenantId }
      );
      setData(response);
    } catch (err) {
      setData(null);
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

  const shifts = data?.shifts ?? [];
  const myEmployeeId = data?.employeeId ?? "";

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
        title="Team Schedule"
        subtitle="Colleagues' published shifts"
        right={
          onBack ? (
            <Pressable onPress={onBack} style={styles.backBtn}>
              <Text style={styles.backText}>Back</Text>
            </Pressable>
          ) : undefined
        }
      />

      <View style={styles.weekNav}>
        <Pressable
          onPress={() => {
            const prev = new Date(weekAnchor);
            prev.setDate(prev.getDate() - 7);
            setWeekAnchor(prev);
          }}
          style={styles.navBtn}
        >
          <Text style={styles.navBtnText}>‹</Text>
        </Pressable>
        <Text style={styles.weekLabel}>
          {formatDate(weekStart.toISOString())} – {formatDate(weekDays[6]!.toISOString())}
        </Text>
        <Pressable
          onPress={() => {
            const next = new Date(weekAnchor);
            next.setDate(next.getDate() + 7);
            setWeekAnchor(next);
          }}
          style={styles.navBtn}
        >
          <Text style={styles.navBtnText}>›</Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />
        }
      >
        {error ? <Text style={styles.error}>{error}</Text> : null}

        {weekDays.map((day) => {
          const dayShifts = shifts.filter((shift) =>
            isSameCalendarDay(new Date(shift.startTime), day)
          );
          const isToday = isSameCalendarDay(day, new Date());

          return (
            <View key={day.toISOString()} style={styles.daySection}>
              <Text style={[styles.dayTitle, isToday && styles.dayTitleToday]}>
                {formatDate(day.toISOString())}
              </Text>
              {dayShifts.length === 0 ? (
                <Text style={styles.emptyDay}>No shifts</Text>
              ) : (
                dayShifts.map((shift) => {
                  const isMine = shift.employee.id === myEmployeeId;
                  const canSwap =
                    !isMine && new Date(shift.startTime).getTime() >= Date.now();

                  return (
                    <Card
                      key={shift.id}
                      accent={isMine ? "orange" : "navy"}
                      style={styles.shiftCard}
                    >
                      <Text style={styles.personName}>
                        {formatPersonName(shift.employee)}
                        {isMine ? " (You)" : ""}
                      </Text>
                      <Text style={styles.shiftTime}>
                        {formatShiftRange(shift.startTime, shift.endTime)}
                      </Text>
                      {shift.location ? (
                        <Text style={styles.location}>{shift.location}</Text>
                      ) : null}
                      {canSwap ? (
                        <Button
                          label="Request swap"
                          variant="outline"
                          onPress={() => onRequestSwap(shift.id)}
                          style={styles.swapBtn}
                        />
                      ) : null}
                    </Card>
                  );
                })
              )}
            </View>
          );
        })}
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
  backBtn: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  backText: {
    color: colors.white,
    fontWeight: "600",
    fontSize: 15,
  },
  weekNav: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  navBtn: {
    padding: spacing.sm,
  },
  navBtnText: {
    fontSize: 24,
    color: colors.navy,
    fontWeight: "600",
  },
  weekLabel: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.navy,
  },
  content: {
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xxxl,
  },
  error: {
    color: colors.danger,
    marginBottom: spacing.md,
    fontSize: 14,
  },
  daySection: {
    marginTop: spacing.lg,
  },
  dayTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.navy,
    marginBottom: spacing.sm,
  },
  dayTitleToday: {
    color: colors.orange,
  },
  emptyDay: {
    fontSize: 13,
    color: colors.muted,
  },
  shiftCard: {
    marginBottom: spacing.sm,
  },
  personName: {
    fontSize: 16,
    fontWeight: "600",
    color: colors.navy,
  },
  shiftTime: {
    marginTop: 4,
    fontSize: 14,
    color: colors.navy,
  },
  location: {
    marginTop: 4,
    fontSize: 13,
    color: colors.muted,
  },
  swapBtn: {
    marginTop: spacing.md,
  },
});
