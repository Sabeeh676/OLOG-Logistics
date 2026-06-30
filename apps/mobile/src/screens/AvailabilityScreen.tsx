import { useCallback, useEffect, useState } from "react";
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
import { isValidTime, WEEKDAY_OPTIONS } from "@/constants/weekdays";
import { colors } from "@/theme";
import type { AvailabilityRecord, CreateAvailabilityPayload, SessionUser } from "@/types/api";
import { formatDateKey, todayDateKey } from "@/utils/dates";

type AvailabilityScreenProps = {
  token: string;
  tenantId: string;
  user: SessionUser;
};

const DEFAULT_DAYS: number[] = [];

export function AvailabilityScreen({ token, tenantId, user }: AvailabilityScreenProps) {
  const [records, setRecords] = useState<AvailabilityRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showForm, setShowForm] = useState(false);

  const [isRecurring, setIsRecurring] = useState(true);
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>(DEFAULT_DAYS);
  const [specificDate, setSpecificDate] = useState(todayDateKey());
  const [endDate, setEndDate] = useState("");
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("17:00");
  const [notes, setNotes] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const data = await apiRequest<AvailabilityRecord[]>("/api/v1/availability/me", {
        token,
        tenantId,
      });
      setRecords(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load availability.");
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

  function toggleDay(day: number) {
    setDaysOfWeek((current) =>
      current.includes(day) ? current.filter((value) => value !== day) : [...current, day]
    );
  }

  function resetForm() {
    setIsRecurring(true);
    setDaysOfWeek(DEFAULT_DAYS);
    setSpecificDate(todayDateKey());
    setEndDate("");
    setStartTime("09:00");
    setEndTime("17:00");
    setNotes("");
  }

  async function handleSubmit() {
    if (!isValidTime(startTime) || !isValidTime(endTime)) {
      setError("Use HH:MM format for times (e.g. 09:00).");
      return;
    }

    if (isRecurring && daysOfWeek.length === 0) {
      setError("Select at least one day for weekly unavailability.");
      return;
    }

    if (!isRecurring && !/^\d{4}-\d{2}-\d{2}$/.test(specificDate)) {
      setError("Enter the date as YYYY-MM-DD.");
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");

    const payload: CreateAvailabilityPayload = {
      kind: "UNAVAILABLE",
      isRecurring,
      daysOfWeek: isRecurring ? daysOfWeek : undefined,
      specificDate: !isRecurring ? specificDate : undefined,
      endDate: !isRecurring && endDate.trim() ? endDate.trim() : undefined,
      startTime: startTime.trim(),
      endTime: endTime.trim(),
      notes: notes.trim() || undefined,
    };

    try {
      await apiRequest<AvailabilityRecord>("/api/v1/availability/me", {
        method: "POST",
        token,
        tenantId,
        body: payload,
      });
      setNotice("Saved. Managers will see scheduling conflicts for these times.");
      resetForm();
      setShowForm(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save availability.");
    } finally {
      setSaving(false);
    }
  }

  function confirmRemove(id: string) {
    Alert.alert(
      "Remove this block?",
      "Schedulers will no longer see this unavailability conflict.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: () => void removeRecord(id),
        },
      ]
    );
  }

  async function removeRecord(id: string) {
    try {
      await apiRequest(`/api/v1/availability/me?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
        token,
        tenantId,
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to remove availability.");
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
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />
      }
    >
      <ScreenHeader
        title="My Availability"
        subtitle={`${user.name} · Tell managers when you cannot work`}
      />

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {notice ? <Text style={styles.notice}>{notice}</Text> : null}

      <Pressable
        style={styles.addToggle}
        onPress={() => {
          setShowForm((open) => !open);
          setError("");
          setNotice("");
        }}
      >
        <Text style={styles.addToggleText}>
          {showForm ? "Hide form" : "+ Add unavailability"}
        </Text>
      </Pressable>

      {showForm ? (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Pattern</Text>
          <View style={styles.row}>
            <Pressable
              style={[styles.chip, isRecurring && styles.chipActive]}
              onPress={() => setIsRecurring(true)}
            >
              <Text style={[styles.chipText, isRecurring && styles.chipTextActive]}>
                Repeats weekly
              </Text>
            </Pressable>
            <Pressable
              style={[styles.chip, !isRecurring && styles.chipActive]}
              onPress={() => setIsRecurring(false)}
            >
              <Text style={[styles.chipText, !isRecurring && styles.chipTextActive]}>
                One-off date
              </Text>
            </Pressable>
          </View>

          {isRecurring ? (
            <>
              <Text style={styles.label}>Days</Text>
              <View style={styles.dayRow}>
                {WEEKDAY_OPTIONS.map((day) => {
                  const selected = daysOfWeek.includes(day.value);
                  return (
                    <Pressable
                      key={day.value}
                      style={[styles.dayChip, selected && styles.dayChipActive]}
                      onPress={() => toggleDay(day.value)}
                    >
                      <Text
                        style={[styles.dayChipText, selected && styles.dayChipTextActive]}
                      >
                        {day.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </>
          ) : (
            <>
              <Text style={styles.label}>Date (YYYY-MM-DD)</Text>
              <TextInput
                style={styles.input}
                value={specificDate}
                onChangeText={setSpecificDate}
                placeholder="2026-06-25"
                autoCapitalize="none"
              />
              <Text style={styles.label}>End date (optional)</Text>
              <TextInput
                style={styles.input}
                value={endDate}
                onChangeText={setEndDate}
                placeholder="2026-06-30"
                autoCapitalize="none"
              />
            </>
          )}

          <View style={styles.timeRow}>
            <View style={styles.timeField}>
              <Text style={styles.label}>From</Text>
              <TextInput
                style={styles.input}
                value={startTime}
                onChangeText={setStartTime}
                placeholder="09:00"
                autoCapitalize="none"
              />
            </View>
            <View style={styles.timeField}>
              <Text style={styles.label}>To</Text>
              <TextInput
                style={styles.input}
                value={endTime}
                onChangeText={setEndTime}
                placeholder="17:00"
                autoCapitalize="none"
              />
            </View>
          </View>

          <Text style={styles.label}>Notes (optional)</Text>
          <TextInput
            style={styles.input}
            value={notes}
            onChangeText={setNotes}
            placeholder="e.g. School pickup"
          />

          <Pressable
            style={[styles.saveBtn, saving && styles.saveBtnDisabled]}
            disabled={saving}
            onPress={() => void handleSubmit()}
          >
            <Text style={styles.saveBtnText}>{saving ? "Saving…" : "Save availability"}</Text>
          </Pressable>
        </View>
      ) : null}

      <Text style={styles.sectionTitle}>Current blocks</Text>
      {records.length === 0 ? (
        <Text style={styles.empty}>No unavailability set yet.</Text>
      ) : (
        records.map((record) => (
          <View key={record.id} style={styles.recordCard}>
            <View style={styles.recordBody}>
              <Text style={styles.recordSummary}>{record.summary}</Text>
              {record.specificDate && !record.isRecurring ? (
                <Text style={styles.recordMeta}>
                  {formatDateKey(record.specificDate)}
                  {record.endDate ? ` → ${formatDateKey(record.endDate)}` : ""}
                </Text>
              ) : null}
              {record.notes ? <Text style={styles.recordNotes}>{record.notes}</Text> : null}
            </View>
            <Pressable
              style={styles.removeBtn}
              onPress={() => confirmRemove(record.id)}
              hitSlop={8}
            >
              <Text style={styles.removeText}>Remove</Text>
            </Pressable>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  content: {
    paddingBottom: 40,
  },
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
  notice: {
    marginHorizontal: 20,
    marginBottom: 8,
    color: "#047857",
    fontSize: 14,
    backgroundColor: "#ecfdf5",
    borderRadius: 8,
    padding: 10,
  },
  addToggle: {
    marginHorizontal: 20,
    marginBottom: 12,
    backgroundColor: colors.white,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    borderStyle: "dashed",
    paddingVertical: 12,
    alignItems: "center",
  },
  addToggleText: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.navy,
  },
  card: {
    marginHorizontal: 20,
    marginBottom: 20,
    backgroundColor: colors.white,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
  },
  sectionTitle: {
    marginHorizontal: 20,
    marginBottom: 10,
    fontSize: 13,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.4,
    color: colors.muted,
  },
  label: {
    marginTop: 12,
    marginBottom: 6,
    fontSize: 13,
    fontWeight: "600",
    color: colors.navy,
  },
  row: {
    flexDirection: "row",
    gap: 8,
    marginTop: 4,
  },
  chip: {
    flex: 1,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 10,
    alignItems: "center",
    backgroundColor: colors.canvas,
  },
  chipActive: {
    borderColor: colors.orange,
    backgroundColor: "#fff8f3",
  },
  chipText: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.muted,
  },
  chipTextActive: {
    color: colors.navy,
  },
  dayRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  dayChip: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: colors.canvas,
  },
  dayChipActive: {
    borderColor: colors.orange,
    backgroundColor: colors.orange,
  },
  dayChipText: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.muted,
  },
  dayChipTextActive: {
    color: colors.white,
  },
  timeRow: {
    flexDirection: "row",
    gap: 12,
  },
  timeField: {
    flex: 1,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    backgroundColor: colors.canvas,
    color: colors.navy,
  },
  saveBtn: {
    marginTop: 16,
    backgroundColor: colors.orange,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: "center",
  },
  saveBtnDisabled: {
    opacity: 0.6,
  },
  saveBtnText: {
    color: colors.white,
    fontWeight: "700",
    fontSize: 15,
  },
  empty: {
    marginHorizontal: 20,
    fontSize: 14,
    color: colors.muted,
  },
  recordCard: {
    marginHorizontal: 20,
    marginBottom: 10,
    backgroundColor: colors.white,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  recordBody: {
    flex: 1,
  },
  recordSummary: {
    fontSize: 15,
    fontWeight: "600",
    color: colors.navy,
  },
  recordMeta: {
    marginTop: 4,
    fontSize: 12,
    color: colors.muted,
  },
  recordNotes: {
    marginTop: 4,
    fontSize: 13,
    color: colors.muted,
  },
  removeBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  removeText: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.danger,
  },
});
