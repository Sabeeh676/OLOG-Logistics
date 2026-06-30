import { useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
} from "react-native";
import { submitPunch } from "@/attendance/submit-punch";
import { ApiRequestError } from "@/api/client";
import { capturePunchLocation } from "@/location/capture";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { colors, radii, spacing } from "@/theme";
import { COMPANY_NAME } from "@/constants/branding";
import type { DriverShift } from "@/types/api";
import { formatShiftRange } from "@/utils/dates";

type ShiftDetailScreenProps = {
  shift: DriverShift;
  token: string;
  tenantId: string;
  onBack: () => void;
};

type ClockAction = "CLOCK_IN" | "CLOCK_OUT";

export function ShiftDetailScreen({
  shift,
  token,
  tenantId,
  onBack,
}: ShiftDetailScreenProps) {
  const [loadingAction, setLoadingAction] = useState<ClockAction | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [coordsPreview, setCoordsPreview] = useState<string>("");

  async function handleClock(action: ClockAction) {
    setLoadingAction(action);
    setError("");
    setMessage("");

    try {
      const location = await capturePunchLocation();
      setCoordsPreview(location.label);

      const result = await submitPunch({
        token,
        tenantId,
        type: action,
        shiftId: shift.id,
        latitude: location.latitude,
        longitude: location.longitude,
      });

      setMessage(result.message);
    } catch (err) {
      if (err instanceof ApiRequestError && err.code === "OUT_OF_BOUNDS") {
        setError(
          err.message ||
            "Clock-in blocked: you are outside the allowed depot radius."
        );
      } else {
        setError(err instanceof Error ? err.message : "Clock action failed.");
      }
    } finally {
      setLoadingAction(null);
    }
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Pressable onPress={onBack} style={styles.backButton}>
        <Text style={styles.backText}>← Back to shifts</Text>
      </Pressable>

      <Text style={styles.title}>{shift.depotName ?? shift.location ?? "Shift"}</Text>
      {shift.depotAddress ? (
        <Text style={styles.address}>{shift.depotAddress}</Text>
      ) : null}

      <Card accent="orange" style={styles.infoCard}>
        <Text style={styles.infoLabel}>Schedule</Text>
        <Text style={styles.infoValue}>
          {formatShiftRange(shift.startTime, shift.endTime)}
        </Text>

        <Text style={[styles.infoLabel, styles.infoSpacing]}>Status</Text>
        <Text style={styles.infoValue}>{shift.status}</Text>

        {coordsPreview ? (
          <>
            <Text style={[styles.infoLabel, styles.infoSpacing]}>Last GPS fix</Text>
            <Text style={styles.infoValue}>{coordsPreview}</Text>
          </>
        ) : null}
      </Card>

      {message ? <Text style={styles.success}>{message}</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Button
        label="Clock In with GPS"
        onPress={() => void handleClock("CLOCK_IN")}
        loading={loadingAction === "CLOCK_IN"}
        disabled={loadingAction !== null && loadingAction !== "CLOCK_IN"}
        style={styles.clockBtn}
      />

      <Button
        label="Clock Out with GPS"
        onPress={() => void handleClock("CLOCK_OUT")}
        variant="outline"
        loading={loadingAction === "CLOCK_OUT"}
        disabled={loadingAction !== null && loadingAction !== "CLOCK_OUT"}
        style={styles.clockBtn}
      />

      <Text style={styles.hint}>
        Your coordinates are sent to {COMPANY_NAME} for geofence verification and live shift
        tracking while you are clocked in.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  content: {
    paddingTop: spacing.lg,
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xxxl,
  },
  backButton: {
    marginBottom: 12,
  },
  backText: {
    color: colors.orange,
    fontWeight: "600",
    fontSize: 15,
  },
  title: {
    fontSize: 28,
    fontWeight: "700",
    color: colors.navy,
  },
  address: {
    marginTop: 8,
    fontSize: 15,
    lineHeight: 22,
    color: colors.muted,
  },
  infoCard: {
    marginTop: spacing.xl,
  },
  infoLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.muted,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  infoValue: {
    marginTop: 4,
    fontSize: 16,
    color: colors.navy,
    fontWeight: "500",
  },
  infoSpacing: {
    marginTop: 14,
  },
  clockBtn: {
    marginTop: spacing.lg,
  },
  success: {
    marginTop: 16,
    color: colors.success,
    fontSize: 15,
    fontWeight: "600",
  },
  error: {
    marginTop: 16,
    color: colors.danger,
    fontSize: 15,
    lineHeight: 22,
  },
  hint: {
    marginTop: 16,
    fontSize: 13,
    lineHeight: 20,
    color: colors.muted,
  },
});
