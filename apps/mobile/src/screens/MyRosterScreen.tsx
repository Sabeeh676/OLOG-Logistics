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
import { apiRequest, ApiRequestError } from "@/api/client";
import { ScreenHeader } from "@/components/ScreenHeader";
import { colors, layout, spacing } from "@/theme";
import type { MyRosterResponse, SessionUser } from "@/types/api";

function formatWeekday(date: Date): string {
  return date.toLocaleDateString(undefined, { weekday: "short" });
}

function formatShortDate(date: Date): string {
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

const BLOCK_STYLES: Record<
  string,
  { backgroundColor: string; color: string; label: string }
> = {
  STANDARD_PARCEL: {
    backgroundColor: "#d1fae5",
    color: "#064e3b",
    label: "Standard Parcel",
  },
  BACKUP: { backgroundColor: "#dbeafe", color: "#1e3a8a", label: "Backup" },
  TRAINING: { backgroundColor: "#ffedd5", color: "#9a3412", label: "Training" },
  TRAINEE_OR: {
    backgroundColor: "#fef3c7",
    color: "#78350f",
    label: "Trainee OR",
  },
  TRAINER_OR: {
    backgroundColor: "#ffedd5",
    color: "#7c2d12",
    label: "Trainer OR",
  },
  TRAINING_CL: {
    backgroundColor: "#ecfccb",
    color: "#365314",
    label: "Training CL",
  },
  DISPATCH: { backgroundColor: "#fce7f3", color: "#831843", label: "Dispatch" },
  OFF: { backgroundColor: "#fee2e2", color: "#991b1b", label: "Off" },
  UNAVAILABLE: {
    backgroundColor: "#fef2f2",
    color: "#b91c1c",
    label: "Unavailable",
  },
};

function isTrainingBlockType(blockType: string): boolean {
  return (
    blockType === "TRAINING" ||
    blockType === "TRAINEE_OR" ||
    blockType === "TRAINER_OR" ||
    blockType === "TRAINING_CL"
  );
}

type MyRosterScreenProps = {
  token: string;
  tenantId: string;
  user: SessionUser;
};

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

function toWeekStartKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatCellLabel(
  blockType: string,
  note: string | null
): string {
  const label = BLOCK_STYLES[blockType]?.label ?? blockType;
  if (isTrainingBlockType(blockType) && note?.trim()) {
    return `${label.toUpperCase()}/${note.trim()}`;
  }
  return label.toUpperCase();
}

export function MyRosterScreen({
  token,
  tenantId,
  user,
}: MyRosterScreenProps) {
  const [weekAnchor, setWeekAnchor] = useState(() => new Date());
  const [roster, setRoster] = useState<MyRosterResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const weekDays = useMemo(() => getWeekDays(weekAnchor), [weekAnchor]);
  const weekStartKey = useMemo(
    () => toWeekStartKey(getWeekStart(weekAnchor)),
    [weekAnchor]
  );

  const assignmentByDay = useMemo(() => {
    const map = new Map<number, MyRosterResponse["assignments"][number]>();
    for (const assignment of roster?.assignments ?? []) {
      map.set(assignment.dayOfWeek, assignment);
    }
    return map;
  }, [roster]);

  const loadRoster = useCallback(async () => {
    setError("");
    try {
      const data = await apiRequest<MyRosterResponse>(
        `/api/v1/roster/me?weekStart=${encodeURIComponent(weekStartKey)}`,
        { token, tenantId }
      );
      setRoster(data);
    } catch (err) {
      setRoster(null);
      if (err instanceof ApiRequestError && err.status === 404) {
        setError("No published roster for this week yet.");
      } else {
        setError(err instanceof Error ? err.message : "Failed to load roster.");
      }
    }
  }, [token, tenantId, weekStartKey]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await loadRoster();
    setRefreshing(false);
  }, [loadRoster]);

  useEffect(() => {
    void (async () => {
      setLoading(true);
      await loadRoster();
      setLoading(false);
    })();
  }, [loadRoster]);

  const weekLabel = `${formatShortDate(weekDays[0]!)} – ${formatShortDate(weekDays[6]!)}`;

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
        title="My Roster"
        subtitle={`${user.name} · ${weekLabel}`}
      />

      <View style={styles.weekNav}>
        <Pressable
          onPress={() => {
            const prev = new Date(weekAnchor);
            prev.setDate(prev.getDate() - 7);
            setWeekAnchor(prev);
          }}
          style={styles.navButton}
        >
          <Text style={styles.navButtonText}>‹ Prev</Text>
        </Pressable>
        <Pressable onPress={() => setWeekAnchor(new Date())} style={styles.navButton}>
          <Text style={styles.navButtonText}>Today</Text>
        </Pressable>
        <Pressable
          onPress={() => {
            const next = new Date(weekAnchor);
            next.setDate(next.getDate() + 7);
            setWeekAnchor(next);
          }}
          style={styles.navButton}
        >
          <Text style={styles.navButtonText}>Next ›</Text>
        </Pressable>
      </View>

      <ScrollView
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void refresh()}
            tintColor={colors.orange}
          />
        }
        contentContainerStyle={styles.scrollContent}
      >
        {error ? (
          <Text style={styles.emptyText}>{error}</Text>
        ) : (
          weekDays.map((day, dayIndex) => {
            const assignment = assignmentByDay.get(dayIndex);
            const blockStyle = assignment
              ? BLOCK_STYLES[assignment.blockType]
              : null;
            const isToday = day.toDateString() === new Date().toDateString();

            return (
              <View
                key={day.toISOString()}
                style={[styles.dayCard, isToday && styles.dayCardToday]}
              >
                <Text style={styles.dayWeekday}>{formatWeekday(day)}</Text>
                <Text style={[styles.dayDate, isToday && styles.dayDateToday]}>
                  {formatShortDate(day)}
                </Text>
                {blockStyle && assignment ? (
                  <View
                    style={[
                      styles.blockBadge,
                      { backgroundColor: blockStyle.backgroundColor },
                    ]}
                  >
                    <Text style={[styles.blockText, { color: blockStyle.color }]}>
                      {formatCellLabel(assignment.blockType, assignment.note)}
                    </Text>
                    {isTrainingBlockType(assignment.blockType) && assignment.note ? (
                      <Text style={[styles.blockNote, { color: blockStyle.color }]}>
                        {assignment.note}
                      </Text>
                    ) : null}
                  </View>
                ) : (
                  <Text style={styles.noAssignment}>—</Text>
                )}
              </View>
            );
          })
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
    justifyContent: "space-between",
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
  },
  navButton: {
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
  },
  navButtonText: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.navy,
  },
  scrollContent: {
    padding: spacing.md,
    gap: spacing.sm,
    paddingBottom: spacing.xl,
  },
  dayCard: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
    padding: spacing.md,
  },
  dayCardToday: {
    borderColor: "#0d9488",
    backgroundColor: "#f0fdfa",
  },
  dayWeekday: {
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
    color: colors.muted,
  },
  dayDate: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.navy,
    marginTop: 2,
    marginBottom: spacing.sm,
  },
  dayDateToday: {
    color: "#0f766e",
  },
  blockBadge: {
    borderRadius: 8,
    padding: spacing.sm,
  },
  blockText: {
    fontSize: 13,
    fontWeight: "700",
  },
  blockNote: {
    fontSize: 12,
    marginTop: 4,
    opacity: 0.9,
  },
  noAssignment: {
    fontSize: 13,
    color: colors.muted,
  },
  emptyText: {
    textAlign: "center",
    color: colors.muted,
    fontSize: 14,
    paddingVertical: spacing.xl,
  },
});
