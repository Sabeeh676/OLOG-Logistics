import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { apiRequest } from "@/api/client";
import { ScreenHeader } from "@/components/ScreenHeader";
import { colors } from "@/theme";
import type { VehicleInspection } from "@/types/api";
import { INSPECTION_TYPE_LABELS } from "@/types/api";
import { formatDate, formatTime } from "@/utils/dates";

type InspectionsScreenProps = {
  token: string;
  tenantId: string;
  onNewInspection: () => void;
};

export function InspectionsScreen({
  token,
  tenantId,
  onNewInspection,
}: InspectionsScreenProps) {
  const [inspections, setInspections] = useState<VehicleInspection[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const data = await apiRequest<VehicleInspection[]>(
        "/api/v1/vehicle-inspections?mine=true",
        { token, tenantId }
      );
      setInspections(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load inspections."
      );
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

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.orange} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="Inspections"
        subtitle="Your pre-trip and post-trip DVIR history"
        right={
          <Pressable style={styles.newBtn} onPress={onNewInspection}>
            <Text style={styles.newBtnText}>+ New</Text>
          </Pressable>
        }
      />

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <FlatList
        data={inspections}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />
        }
        ListEmptyComponent={
          <Text style={styles.empty}>No inspections submitted yet.</Text>
        }
        renderItem={({ item }) => (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>
              {INSPECTION_TYPE_LABELS[item.inspectionType]} · Unit{" "}
              {item.vehicle?.unitNumber ?? "—"}
            </Text>
            <Text style={styles.cardMeta}>
              {formatDate(item.submittedAt)} · {formatTime(item.submittedAt)}
            </Text>
            <Text
              style={[
                styles.status,
                item.hasDefects ? styles.statusWarn : styles.statusOk,
              ]}
            >
              {item.status.replace(/_/g, " ")}
              {item.hasDefects ? " · defects noted" : ""}
            </Text>
          </View>
        )}
      />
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
    backgroundColor: colors.canvas,
  },
  newBtn: {
    backgroundColor: colors.orange,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  newBtnText: {
    color: colors.white,
    fontWeight: "700",
    fontSize: 13,
  },
  error: {
    marginHorizontal: 20,
    marginBottom: 8,
    color: colors.danger,
    fontSize: 14,
  },
  list: {
    padding: 20,
  },
  empty: {
    textAlign: "center",
    color: colors.muted,
    marginTop: 40,
    fontSize: 15,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 10,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: colors.navy,
  },
  cardMeta: {
    marginTop: 4,
    fontSize: 13,
    color: colors.muted,
  },
  status: {
    marginTop: 8,
    fontSize: 13,
    fontWeight: "600",
  },
  statusOk: {
    color: colors.success,
  },
  statusWarn: {
    color: colors.orange,
  },
});
