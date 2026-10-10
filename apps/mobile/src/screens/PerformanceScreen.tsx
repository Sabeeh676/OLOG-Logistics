import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { apiRequest } from "@/api/client";
import { ScreenHeader } from "@/components/ScreenHeader";
import { Card } from "@/components/ui/Card";
import { colors, layout, spacing } from "@/theme";
import type { AmazonPerformanceSnapshot } from "@/types/api";

type PerformanceScreenProps = {
  token: string;
  tenantId: string;
};

function standingColor(standing: string | null): string {
  const value = (standing ?? "").toLowerCase();
  if (value.includes("fantastic")) return colors.success;
  if (value.includes("poor")) return colors.danger;
  if (value.includes("fair")) return colors.orange;
  return colors.navy;
}

export function PerformanceScreen({ token, tenantId }: PerformanceScreenProps) {
  const [latest, setLatest] = useState<AmazonPerformanceSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const data = await apiRequest<{ latest: AmazonPerformanceSnapshot | null }>(
        "/api/v1/amazon-performance/me",
        { token, tenantId }
      );
      setLatest(data.latest);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load performance.");
    }
  }, [token, tenantId]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void (async () => {
        setLoading(true);
        await load();
        if (active) setLoading(false);
      })();
      return () => {
        active = false;
      };
    }, [load])
  );

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  return (
    <ScrollView
      style={layout.screen}
      contentContainerStyle={layout.screenContent}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => void refresh()}
          tintColor={colors.orange}
        />
      }
    >
      <ScreenHeader
        title="My Performance"
        subtitle="Latest Amazon week imported by your company"
      />

      {loading ? (
        <ActivityIndicator size="large" color={colors.orange} />
      ) : error ? (
        <Text style={styles.error}>{error}</Text>
      ) : !latest ? (
        <Card>
          <Text style={styles.empty}>No Amazon week has been imported yet.</Text>
        </Card>
      ) : (
        <View style={styles.stack}>
          <Text style={styles.week}>{latest.weekLabel ?? "Latest week"}</Text>
          <Card accent="orange">
            <Text style={styles.label}>Overall Standing</Text>
            {latest.overallScore != null ? (
              <Text style={styles.score}>{latest.overallScore}</Text>
            ) : null}
            <Text style={[styles.standing, { color: standingColor(latest.overallStanding) }]}>
              {latest.overallStanding ?? "No data"}
            </Text>
          </Card>
          <Card>
            <Text style={styles.label}>Safety and Compliance</Text>
            <Text style={[styles.standing, { color: standingColor(latest.safetyStanding) }]}>
              {latest.safetyStanding ?? "No data"}
            </Text>
          </Card>
          <Card>
            <Text style={styles.label}>Quality</Text>
            <Text style={[styles.standing, { color: standingColor(latest.qualityStanding) }]}>
              {latest.qualityStanding ?? "No data"}
            </Text>
          </Card>
          <Card>
            <Text style={styles.label}>Service Reliability</Text>
            <Text style={[styles.standing, { color: standingColor(latest.reliabilityStanding) }]}>
              {latest.reliabilityStanding ?? "No data"}
            </Text>
          </Card>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: spacing.md,
  },
  week: {
    color: colors.muted,
    fontSize: 13,
  },
  label: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
  },
  score: {
    color: colors.navy,
    fontSize: 32,
    fontWeight: "800",
    marginTop: spacing.sm,
  },
  standing: {
    fontSize: 18,
    fontWeight: "700",
    marginTop: spacing.xs,
  },
  empty: {
    color: colors.muted,
    fontSize: 14,
  },
  error: {
    color: colors.danger,
    fontSize: 14,
  },
});
