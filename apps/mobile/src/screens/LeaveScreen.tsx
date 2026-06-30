import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { apiRequest } from "@/api/client";
import { colors } from "@/theme";
import type {
  CreateLeaveRequestPayload,
  CreateLeaveRequestResponse,
  LeaveBalance,
  LeaveBalancesResponse,
  LeaveRequest,
  LeaveRequestsResponse,
  LeaveType,
  SessionUser,
} from "@/types/api";
import { LEAVE_TYPE_LABELS } from "@/types/api";
import { formatDateKey, todayDateKey } from "@/utils/dates";

const SUBMIT_LEAVE_TYPES: LeaveType[] = [
  "VACATION",
  "SICK",
  "PTO",
  "PERSONAL",
  "UNPAID",
];

type LeaveScreenProps = {
  token: string;
  tenantId: string;
  user: SessionUser;
};

export function LeaveScreen({ token, tenantId, user }: LeaveScreenProps) {
  const [balances, setBalances] = useState<LeaveBalance[]>([]);
  const [requests, setRequests] = useState<LeaveRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [leaveType, setLeaveType] = useState<LeaveType>("VACATION");
  const [startDate, setStartDate] = useState(todayDateKey());
  const [endDate, setEndDate] = useState(todayDateKey());
  const [reason, setReason] = useState("");
  const [showForm, setShowForm] = useState(false);

  const loadData = useCallback(async () => {
    setError("");
    try {
      const [balanceData, requestData] = await Promise.all([
        apiRequest<LeaveBalancesResponse>("/api/v1/leave/balances", {
          token,
          tenantId,
        }),
        apiRequest<LeaveRequestsResponse>("/api/v1/leave/requests/me", {
          token,
          tenantId,
        }),
      ]);
      setBalances(balanceData.balances);
      setRequests(requestData.requests);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load leave data.");
    }
  }, [token, tenantId]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  }, [loadData]);

  useEffect(() => {
    void (async () => {
      setLoading(true);
      await loadData();
      setLoading(false);
    })();
  }, [loadData]);

  const submitRequest = async () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
      setError("Dates must be YYYY-MM-DD.");
      return;
    }
    if (endDate < startDate) {
      setError("End date cannot be before start date.");
      return;
    }

    setSubmitting(true);
    setError("");
    setNotice("");
    const payload: CreateLeaveRequestPayload = {
      leaveType,
      startDate,
      endDate,
    };
    if (reason.trim()) {
      payload.reason = reason.trim();
    }

    try {
      const result = await apiRequest<CreateLeaveRequestResponse>(
        "/api/v1/leave/requests/me",
        {
          method: "POST",
          token,
          tenantId,
          body: payload,
        }
      );
      setRequests((prev) => [result.request, ...prev]);
      setNotice(result.message);
      setShowForm(false);
      setReason("");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit leave request.");
    } finally {
      setSubmitting(false);
    }
  };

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
      <Text style={styles.title}>Leave Management</Text>
      <Text style={styles.subtitle}>
        {user.name} · {user.tenantName ?? "Your company"}
      </Text>

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {notice ? <Text style={styles.notice}>{notice}</Text> : null}

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Available balances</Text>
        {balances.length === 0 ? (
          <Text style={styles.emptyText}>No leave balances configured yet.</Text>
        ) : (
          balances.map((balance) => (
            <View key={balance.id} style={styles.balanceCard}>
              <Text style={styles.balanceType}>
                {LEAVE_TYPE_LABELS[balance.leaveType]}
              </Text>
              <Text style={styles.balanceHours}>
                {balance.available.toFixed(1)}h available
              </Text>
              <Text style={styles.balanceMeta}>
                {balance.used.toFixed(1)}h used · {balance.allocated.toFixed(1)}h
                allocated
              </Text>
            </View>
          ))
        )}
      </View>

      <Pressable
        style={styles.primaryButton}
        onPress={() => setShowForm((v) => !v)}
      >
        <Text style={styles.primaryButtonText}>
          {showForm ? "Hide form" : "Submit leave request"}
        </Text>
      </Pressable>

      {showForm ? (
        <View style={styles.formCard}>
          <Text style={styles.formTitle}>New leave request</Text>

          <Text style={styles.label}>Leave type</Text>
          <View style={styles.chipRow}>
            {SUBMIT_LEAVE_TYPES.map((type) => (
              <Pressable
                key={type}
                style={[styles.chip, leaveType === type && styles.chipActive]}
                onPress={() => setLeaveType(type)}
              >
                <Text
                  style={[
                    styles.chipText,
                    leaveType === type && styles.chipTextActive,
                  ]}
                >
                  {LEAVE_TYPE_LABELS[type]}
                </Text>
              </Pressable>
            ))}
          </View>

          <Text style={styles.label}>Start date (YYYY-MM-DD)</Text>
          <TextInput
            style={styles.input}
            value={startDate}
            onChangeText={setStartDate}
            placeholder="2026-06-20"
            autoCapitalize="none"
            autoCorrect={false}
          />

          <Text style={styles.label}>End date (YYYY-MM-DD)</Text>
          <TextInput
            style={styles.input}
            value={endDate}
            onChangeText={setEndDate}
            placeholder="2026-06-22"
            autoCapitalize="none"
            autoCorrect={false}
          />

          <Text style={styles.label}>Reason (optional)</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            value={reason}
            onChangeText={setReason}
            placeholder="Brief reason for your supervisor"
            multiline
            numberOfLines={3}
          />

          <Pressable
            style={[styles.submitButton, submitting && styles.buttonDisabled]}
            disabled={submitting}
            onPress={() => void submitRequest()}
          >
            <Text style={styles.submitButtonText}>
              {submitting ? "Submitting…" : "Submit request"}
            </Text>
          </Pressable>
        </View>
      ) : null}

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Your requests</Text>
        {requests.length === 0 ? (
          <Text style={styles.emptyText}>No leave requests yet.</Text>
        ) : (
          requests.map((request) => (
            <View key={request.id} style={styles.requestCard}>
              <View style={styles.requestHeader}>
                <Text style={styles.requestType}>
                  {LEAVE_TYPE_LABELS[request.leaveType]}
                </Text>
                <Text style={styles.requestStatus}>{request.status}</Text>
              </View>
              <Text style={styles.requestDates}>
                {formatDateKey(request.startDate)} – {formatDateKey(request.endDate)}
              </Text>
              <Text style={styles.requestMeta}>
                {request.totalHours.toFixed(1)}h
                {request.insufficientBalance ? " · Insufficient balance flagged" : ""}
              </Text>
              {request.reason ? (
                <Text style={styles.requestReason}>{request.reason}</Text>
              ) : null}
            </View>
          ))
        )}
      </View>
    </ScrollView>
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
  section: {
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: colors.navy,
    marginBottom: 10,
  },
  emptyText: {
    color: colors.muted,
    fontSize: 15,
  },
  balanceCard: {
    backgroundColor: colors.white,
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  balanceType: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.navy,
  },
  balanceHours: {
    marginTop: 4,
    fontSize: 20,
    fontWeight: "700",
    color: colors.orange,
  },
  balanceMeta: {
    marginTop: 4,
    fontSize: 13,
    color: colors.muted,
  },
  primaryButton: {
    backgroundColor: colors.navy,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: "center",
    marginBottom: 16,
  },
  primaryButtonText: {
    color: colors.white,
    fontWeight: "700",
    fontSize: 15,
  },
  formCard: {
    backgroundColor: colors.white,
    borderRadius: 14,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: colors.border,
  },
  formTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: colors.navy,
    marginBottom: 14,
  },
  label: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.muted,
    marginBottom: 6,
    marginTop: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: colors.navy,
    backgroundColor: colors.canvas,
  },
  textArea: {
    minHeight: 80,
    textAlignVertical: "top",
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  chip: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.canvas,
  },
  chipActive: {
    backgroundColor: colors.orange,
    borderColor: colors.orange,
  },
  chipText: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.navy,
  },
  chipTextActive: {
    color: colors.white,
  },
  submitButton: {
    marginTop: 16,
    backgroundColor: colors.orange,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: "center",
  },
  submitButtonText: {
    color: colors.white,
    fontWeight: "700",
    fontSize: 15,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  requestCard: {
    backgroundColor: colors.white,
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  requestHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  requestType: {
    fontWeight: "700",
    color: colors.navy,
    fontSize: 15,
  },
  requestStatus: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.orange,
    textTransform: "uppercase",
  },
  requestDates: {
    marginTop: 6,
    color: colors.navy,
    fontSize: 14,
  },
  requestMeta: {
    marginTop: 4,
    fontSize: 13,
    color: colors.muted,
  },
  requestReason: {
    marginTop: 8,
    fontSize: 14,
    color: colors.muted,
    fontStyle: "italic",
  },
});
