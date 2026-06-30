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
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { colors, layout, spacing } from "@/theme";
import type { DispatchBoardResponse, DispatchRoute, RouteStatus } from "@/types/api";
import { ROUTE_STATUS_LABELS } from "@/types/api";

type DispatchBoardScreenProps = {
  token: string;
  tenantId: string;
  onBack?: () => void;
};

function routeStatusTone(
  status: RouteStatus
): "orange" | "success" | "muted" | "danger" {
  switch (status) {
    case "EN_ROUTE":
      return "orange";
    case "DELIVERED":
      return "success";
    case "CANCELLED":
      return "danger";
    default:
      return "muted";
  }
}

function formatDriver(route: DispatchRoute): string {
  if (!route.driver) return "Unassigned";
  return `${route.driver.firstName} ${route.driver.lastName}`;
}

export function DispatchBoardScreen({
  token,
  tenantId,
  onBack,
}: DispatchBoardScreenProps) {
  const [board, setBoard] = useState<DispatchBoardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [origin, setOrigin] = useState("");
  const [destination, setDestination] = useState("");
  const [notes, setNotes] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const data = await apiRequest<DispatchBoardResponse>(
        "/api/v1/mobile/dispatch-board",
        { token, tenantId }
      );
      setBoard(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load dispatch board.");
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

  async function createRoute() {
    if (!origin.trim() || !destination.trim()) {
      Alert.alert("Missing fields", "Enter origin and destination.");
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest("/api/v1/routes", {
        method: "POST",
        token,
        tenantId,
        body: {
          origin: origin.trim(),
          destination: destination.trim(),
          notes: notes.trim() || undefined,
          status: "PENDING",
        },
      });
      setOrigin("");
      setDestination("");
      setNotes("");
      setShowCreate(false);
      await load();
    } catch (err) {
      Alert.alert(
        "Could not create route",
        err instanceof Error ? err.message : "Request failed."
      );
    } finally {
      setSubmitting(false);
    }
  }

  function pickDriver(route: DispatchRoute) {
    const drivers = (board?.drivers ?? []).filter((driver) => driver.compliant);
    if (drivers.length === 0) {
      Alert.alert("No drivers", "No compliant drivers available to assign.");
      return;
    }

    Alert.alert(
      "Assign driver",
      route.routeNumber,
      [
        { text: "Cancel", style: "cancel" },
        ...drivers.map((driver) => ({
          text: driver.label,
          onPress: () => {
            void updateRoute(route.id, { driverId: driver.id });
          },
        })),
      ],
      { cancelable: true }
    );
  }

  function pickVehicle(route: DispatchRoute) {
    const vehicles = (board?.vehicles ?? []).filter((vehicle) => vehicle.compliant);
    if (vehicles.length === 0) {
      Alert.alert("No vehicles", "No compliant vehicles available to assign.");
      return;
    }

    Alert.alert(
      "Assign vehicle",
      route.routeNumber,
      [
        { text: "Cancel", style: "cancel" },
        ...vehicles.map((vehicle) => ({
          text: vehicle.label,
          onPress: () => {
            void updateRoute(route.id, { vehicleId: vehicle.id });
          },
        })),
      ],
      { cancelable: true }
    );
  }

  async function updateRoute(
    routeId: string,
    body: Record<string, string | null | undefined>
  ) {
    setSubmitting(true);
    try {
      await apiRequest(`/api/v1/routes/${routeId}`, {
        method: "PATCH",
        token,
        tenantId,
        body,
      });
      await load();
    } catch (err) {
      Alert.alert(
        "Update failed",
        err instanceof Error ? err.message : "Request failed."
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.orange} />
      </View>
    );
  }

  const routes = board?.routes ?? [];
  const activeRoutes = routes.filter(
    (route) => route.status === "PENDING" || route.status === "EN_ROUTE"
  );

  return (
    <View style={layout.screen}>
      <ScreenHeader
        title="Dispatch"
        subtitle="Coordinate routes and assignments"
        right={
          onBack ? (
            <Pressable onPress={onBack} style={styles.backBtn}>
              <Text style={styles.backText}>Back</Text>
            </Pressable>
          ) : undefined
        }
      />

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />
        }
      >
        {error ? <Text style={styles.error}>{error}</Text> : null}

        <Button
          label={showCreate ? "Hide new route form" : "Create route"}
          variant="outline"
          onPress={() => setShowCreate((value) => !value)}
        />

        {showCreate ? (
          <Card accent="orange" style={styles.formCard}>
            <TextInput
              value={origin}
              onChangeText={setOrigin}
              placeholder="Origin"
              style={styles.input}
            />
            <TextInput
              value={destination}
              onChangeText={setDestination}
              placeholder="Destination"
              style={styles.input}
            />
            <TextInput
              value={notes}
              onChangeText={setNotes}
              placeholder="Notes (optional)"
              style={styles.input}
            />
            <Button
              label={submitting ? "Creating…" : "Create route"}
              onPress={() => void createRoute()}
              loading={submitting}
            />
          </Card>
        ) : null}

        <Text style={styles.sectionTitle}>Active routes ({activeRoutes.length})</Text>

        {activeRoutes.length === 0 ? (
          <Text style={styles.empty}>No active routes. Create one to get started.</Text>
        ) : (
          activeRoutes.map((route) => (
            <Card key={route.id} accent="navy" style={styles.routeCard}>
              <View style={styles.routeHeader}>
                <Text style={styles.routeNumber}>{route.routeNumber}</Text>
                <Badge
                  label={ROUTE_STATUS_LABELS[route.status]}
                  tone={routeStatusTone(route.status)}
                />
              </View>
              <Text style={styles.routeLine}>
                {route.origin} → {route.destination}
              </Text>
              <Text style={styles.routeMeta}>Driver: {formatDriver(route)}</Text>
              <Text style={styles.routeMeta}>
                Vehicle: {route.vehicle?.unitNumber ?? "Unassigned"}
              </Text>

              <View style={styles.actions}>
                <Button
                  label="Assign driver"
                  variant="outline"
                  onPress={() => pickDriver(route)}
                  disabled={submitting}
                  style={styles.actionBtn}
                />
                <Button
                  label="Assign truck"
                  variant="outline"
                  onPress={() => pickVehicle(route)}
                  disabled={submitting}
                  style={styles.actionBtn}
                />
              </View>

              {route.status === "PENDING" ? (
                <Button
                  label="Deploy (en route)"
                  onPress={() => void updateRoute(route.id, { status: "EN_ROUTE" })}
                  loading={submitting}
                  style={styles.deployBtn}
                />
              ) : null}

              {route.status === "EN_ROUTE" ? (
                <Button
                  label="Mark delivered"
                  onPress={() => void updateRoute(route.id, { status: "DELIVERED" })}
                  loading={submitting}
                  style={styles.deployBtn}
                />
              ) : null}
            </Card>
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
  content: {
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xxxl,
    gap: spacing.md,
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
  },
  formCard: {
    gap: spacing.sm,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: spacing.md,
    fontSize: 15,
    color: colors.navy,
    backgroundColor: colors.white,
  },
  sectionTitle: {
    marginTop: spacing.md,
    fontSize: 16,
    fontWeight: "700",
    color: colors.navy,
  },
  empty: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
  },
  routeCard: {
    marginBottom: spacing.sm,
  },
  routeHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  routeNumber: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.navy,
  },
  routeLine: {
    fontSize: 15,
    color: colors.navy,
    fontWeight: "500",
  },
  routeMeta: {
    marginTop: 4,
    fontSize: 13,
    color: colors.muted,
  },
  actions: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  actionBtn: {
    flex: 1,
  },
  deployBtn: {
    marginTop: spacing.sm,
  },
});
