import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from "react-native";
import { apiRequest, ApiRequestError } from "@/api/client";
import { submitPunch } from "@/attendance/submit-punch";
import { capturePunchLocation } from "@/location/capture";
import { colors } from "@/theme";
import type {
  AttendanceSnapshot,
  MyActivityResponse,
  SessionUser,
  TimePunchRecord,
  TimePunchType,
  TimesheetSummary,
} from "@/types/api";
import {
  ATTENDANCE_STATUS_LABELS,
  PUNCH_TYPE_LABELS,
} from "@/types/api";
import { formatDate, formatDateKey, formatTime } from "@/utils/dates";

type TimecardScreenProps = {
  token: string;
  tenantId: string;
  user: SessionUser;
};

type PunchButton = {
  type: TimePunchType;
  label: string;
  style: "primary" | "danger" | "secondary" | "accent";
};

function buildPunchButtons(snapshot: AttendanceSnapshot): PunchButton[] {
  return snapshot.allowedActions.map((type) => {
    switch (type) {
      case "CLOCK_IN":
        return { type, label: "Clock In", style: "primary" };
      case "CLOCK_OUT":
        return { type, label: "Clock Out", style: "danger" };
      case "BREAK_START":
        return { type, label: "Start Break", style: "secondary" };
      case "BREAK_END":
        return { type, label: "End Break", style: "accent" };
      default:
        return { type, label: PUNCH_TYPE_LABELS[type], style: "secondary" };
    }
  });
}

function needsGps(type: TimePunchType): boolean {
  return type === "CLOCK_IN" || type === "CLOCK_OUT";
}

function StatusBadge({ snapshot }: { snapshot: AttendanceSnapshot }) {
  const statusColor =
    snapshot.status === "WORKING"
      ? colors.success
      : snapshot.status === "ON_BREAK"
        ? colors.orange
        : colors.muted;

  return (
    <View style={[styles.statusBadge, { borderColor: statusColor }]}>
      <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
      <Text style={[styles.statusText, { color: statusColor }]}>
        {ATTENDANCE_STATUS_LABELS[snapshot.status]}
      </Text>
    </View>
  );
}

function punchButtonStyle(style: PunchButton["style"], disabled: boolean): ViewStyle[] {
  const base: ViewStyle[] = [styles.actionButton];
  switch (style) {
    case "primary":
      base.push(styles.actionPrimary);
      break;
    case "danger":
      base.push(styles.actionDanger);
      break;
    case "accent":
      base.push(styles.actionAccent);
      break;
    default:
      base.push(styles.actionSecondary);
      break;
  }
  if (disabled) base.push(styles.buttonDisabled);
  return base;
}

export function TimecardScreen({ token, tenantId, user }: TimecardScreenProps) {
  const [activity, setActivity] = useState<MyActivityResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [punchingType, setPunchingType] = useState<TimePunchType | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [queuedNotice, setQueuedNotice] = useState(false);
  const [coordsPreview, setCoordsPreview] = useState("");

  const loadActivity = useCallback(async () => {
    setError("");
    try {
      const data = await apiRequest<MyActivityResponse>(
        "/api/v1/timesheets/my-activity",
        { token, tenantId }
      );
      setActivity(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load timecard.");
    }
  }, [token, tenantId]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await loadActivity();
    setRefreshing(false);
  }, [loadActivity]);

  useEffect(() => {
    void (async () => {
      setLoading(true);
      await loadActivity();
      setLoading(false);
    })();
  }, [loadActivity]);

  const resolveShiftId = (snapshot: AttendanceSnapshot): string | undefined => {
    return snapshot.activeShift?.id ?? snapshot.lastPunch?.shiftId ?? undefined;
  };

  const handlePunch = async (type: TimePunchType) => {
    if (!activity) return;

    const snapshot = activity.today;
    const shiftId = resolveShiftId(snapshot);

    if (type === "CLOCK_IN" && !shiftId) {
      setError("No active shift found. Open Shifts and pick today's shift to clock in.");
      return;
    }

    setPunchingType(type);
    setError("");
    setNotice("");
    setQueuedNotice(false);

    try {
      let latitude: number | undefined;
      let longitude: number | undefined;

      if (needsGps(type)) {
        if (!shiftId) {
          throw new Error("Shift ID is required to clock in or out.");
        }
        const location = await capturePunchLocation();
        latitude = location.latitude;
        longitude = location.longitude;
        setCoordsPreview(location.label);
      }

      const result = await submitPunch({
        token,
        tenantId,
        type,
        shiftId,
        latitude,
        longitude,
      });

      setNotice(result.message);
      setQueuedNotice(result.queued);
      if (!result.queued) {
        await loadActivity();
      }
    } catch (err) {
      if (err instanceof ApiRequestError && err.code === "OUT_OF_BOUNDS") {
        setError(
          err.message ||
            "Clock-in blocked: you are outside the allowed depot radius."
        );
      } else {
        setError(err instanceof Error ? err.message : "Punch failed.");
      }
    } finally {
      setPunchingType(null);
    }
  };

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.orange} />
      </View>
    );
  }

  const snapshot = activity?.today;
  const punchButtons = snapshot ? buildPunchButtons(snapshot) : [];
  const clockButtons = punchButtons.filter((btn) => needsGps(btn.type));
  const breakButtons = punchButtons.filter((btn) => !needsGps(btn.type));

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />
      }
    >
      <Text style={styles.title}>Today's Timecard</Text>
      <Text style={styles.subtitle}>
        {user.name} · {user.tenantName ?? "Your company"}
      </Text>

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {notice ? (
        <Text style={queuedNotice ? styles.offlineNotice : styles.notice}>
          {notice}
        </Text>
      ) : null}

      {snapshot ? (
        <View style={styles.card}>
          <StatusBadge snapshot={snapshot} />
          {snapshot.activeShift ? (
            <Text style={styles.shiftMeta}>
              Active shift · {snapshot.activeShift.location ?? "Site"} · ends{" "}
              {formatTime(snapshot.activeShift.endTime)}
            </Text>
          ) : (
            <Text style={styles.shiftMeta}>
              No active shift — open Shifts to view today's schedule before clocking in.
            </Text>
          )}
          {snapshot.lastPunch ? (
            <Text style={styles.lastPunch}>
              Last punch: {PUNCH_TYPE_LABELS[snapshot.lastPunch.type]} at{" "}
              {formatTime(snapshot.lastPunch.punchedAt)}
            </Text>
          ) : null}
          {coordsPreview ? (
            <Text style={styles.gpsMeta}>GPS: {coordsPreview}</Text>
          ) : null}

          {clockButtons.length > 0 ? (
            <View style={styles.actionRow}>
              {clockButtons.map((btn) => {
                const disabled = punchingType !== null;
                return (
                  <Pressable
                    key={btn.type}
                    style={punchButtonStyle(btn.style, disabled)}
                    disabled={disabled}
                    onPress={() => void handlePunch(btn.type)}
                  >
                    <Text style={styles.actionButtonText}>
                      {punchingType === btn.type ? "…" : btn.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          {breakButtons.length > 0 ? (
            <View
              style={[
                styles.actionRow,
                clockButtons.length > 0 && styles.actionRowSpaced,
              ]}
            >
              {breakButtons.map((btn) => {
                const disabled = punchingType !== null;
                return (
                  <Pressable
                    key={btn.type}
                    style={punchButtonStyle(btn.style, disabled)}
                    disabled={disabled}
                    onPress={() => void handlePunch(btn.type)}
                  >
                    <Text style={styles.actionButtonText}>
                      {punchingType === btn.type ? "…" : btn.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </View>
      ) : null}

      {snapshot && snapshot.punches.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Today's punches</Text>
          {snapshot.punches.map((punch) => (
            <PunchRow key={punch.id} punch={punch} />
          ))}
        </View>
      ) : null}

      {activity && activity.timesheets.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Recent timesheets</Text>
          {activity.timesheets.map((sheet) => (
            <TimesheetRow key={sheet.id} sheet={sheet} />
          ))}
        </View>
      ) : null}

      {activity && activity.recentPunches.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Recent activity</Text>
          {activity.recentPunches.slice(0, 15).map((punch) => (
            <PunchRow key={`recent-${punch.id}`} punch={punch} showDate />
          ))}
        </View>
      ) : null}
    </ScrollView>
  );
}

function PunchRow({
  punch,
  showDate = false,
}: {
  punch: TimePunchRecord;
  showDate?: boolean;
}) {
  return (
    <View style={styles.punchRow}>
      <View>
        <Text style={styles.punchType}>{PUNCH_TYPE_LABELS[punch.type]}</Text>
        {showDate ? (
          <Text style={styles.punchDate}>{formatDate(punch.punchedAt)}</Text>
        ) : null}
      </View>
      <Text style={styles.punchTime}>{formatTime(punch.punchedAt)}</Text>
    </View>
  );
}

function TimesheetRow({ sheet }: { sheet: TimesheetSummary }) {
  return (
    <View style={styles.punchRow}>
      <View>
        <Text style={styles.punchType}>
          {formatDateKey(sheet.periodStart)} – {formatDateKey(sheet.periodEnd)}
        </Text>
        <Text style={styles.punchDate}>{sheet.status}</Text>
      </View>
      <Text style={styles.punchTime}>{sheet.totalHours.toFixed(1)}h</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  content: {
    paddingTop: 56,
    paddingHorizontal: 16,
    paddingBottom: 32,
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.canvas,
  },
  title: {
    fontSize: 28,
    fontWeight: "700",
    color: colors.navy,
  },
  subtitle: {
    marginTop: 4,
    marginBottom: 16,
    color: colors.muted,
    fontSize: 14,
  },
  error: {
    color: colors.danger,
    marginBottom: 12,
  },
  notice: {
    color: colors.success,
    marginBottom: 12,
    fontWeight: "500",
  },
  offlineNotice: {
    color: colors.orange,
    marginBottom: 12,
    fontWeight: "500",
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: 14,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: colors.border,
  },
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 20,
    borderWidth: 1,
    marginBottom: 12,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 8,
  },
  statusText: {
    fontWeight: "700",
    fontSize: 14,
  },
  shiftMeta: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 8,
  },
  lastPunch: {
    color: colors.navy,
    fontSize: 14,
    marginBottom: 8,
  },
  gpsMeta: {
    color: colors.muted,
    fontSize: 13,
    marginBottom: 16,
  },
  actionRow: {
    flexDirection: "row",
    gap: 12,
  },
  actionRowSpaced: {
    marginTop: 12,
  },
  actionButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: "center",
  },
  actionPrimary: {
    backgroundColor: colors.orange,
  },
  actionSecondary: {
    backgroundColor: colors.orange,
  },
  actionAccent: {
    backgroundColor: colors.navy,
  },
  actionDanger: {
    backgroundColor: colors.danger,
  },
  actionButtonText: {
    color: colors.white,
    fontWeight: "700",
    fontSize: 15,
  },
  buttonDisabled: {
    opacity: 0.45,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: colors.navy,
    marginBottom: 10,
  },
  punchRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: colors.white,
    borderRadius: 10,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  punchType: {
    fontWeight: "600",
    color: colors.navy,
    fontSize: 15,
  },
  punchDate: {
    marginTop: 2,
    fontSize: 12,
    color: colors.muted,
    textTransform: "capitalize",
  },
  punchTime: {
    fontWeight: "600",
    color: colors.navy,
    fontSize: 15,
  },
});
