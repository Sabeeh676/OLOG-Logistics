import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import { apiRequest } from "@/api/client";
import { colors } from "@/theme";
import type {
  InspectionType,
  SubmitInspectionPayload,
  VehicleInspection,
  VehicleOption,
} from "@/types/api";
import { INSPECTION_TYPE_LABELS } from "@/types/api";

type NewInspectionScreenProps = {
  token: string;
  tenantId: string;
  onBack: () => void;
  onSubmitted: () => void;
};

export function NewInspectionScreen({
  token,
  tenantId,
  onBack,
  onSubmitted,
}: NewInspectionScreenProps) {
  const [vehicles, setVehicles] = useState<VehicleOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [vehicleId, setVehicleId] = useState("");
  const [inspectionType, setInspectionType] = useState<InspectionType>("PRE_TRIP");
  const [tiresOk, setTiresOk] = useState(true);
  const [brakesOk, setBrakesOk] = useState(true);
  const [lightsOk, setLightsOk] = useState(true);
  const [fluidsOk, setFluidsOk] = useState(true);
  const [fuelLevel, setFuelLevel] = useState("");
  const [mileage, setMileage] = useState("");
  const [defectNotes, setDefectNotes] = useState("");
  const [defectPhotos, setDefectPhotos] = useState<string[]>([]);
  const [error, setError] = useState("");

  const MAX_PHOTOS = 5;

  const loadVehicles = useCallback(async () => {
    setError("");
    try {
      const data = await apiRequest<VehicleOption[]>("/api/v1/vehicles", {
        token,
        tenantId,
      });
      const active = data.filter((v) => v.isActive);
      setVehicles(active);
      if (active[0]) setVehicleId(active[0].id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load vehicles.");
    }
  }, [token, tenantId]);

  useEffect(() => {
    void (async () => {
      setLoading(true);
      await loadVehicles();
      setLoading(false);
    })();
  }, [loadVehicles]);

  const pickPhotos = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setError("Photo library permission is required.");
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.7,
      base64: true,
      allowsMultipleSelection: true,
      selectionLimit: Math.max(1, MAX_PHOTOS - defectPhotos.length),
    });

    if (result.canceled) return;

    const next = result.assets
      .filter((asset) => asset.base64)
      .map(
        (asset) =>
          `data:${asset.mimeType ?? "image/jpeg"};base64,${asset.base64}`
      );

    setDefectPhotos((current) => [...current, ...next].slice(0, MAX_PHOTOS));
    setError("");
  };

  async function handleSubmit() {
    if (!vehicleId) {
      Alert.alert("Select vehicle", "Choose a vehicle before submitting.");
      return;
    }

    const payload: SubmitInspectionPayload = {
      vehicleId,
      inspectionType,
      tiresOk,
      brakesOk,
      lightsOk,
      fluidsOk,
      fuelLevel: fuelLevel.trim() || undefined,
      mileage: mileage.trim() ? Number.parseInt(mileage, 10) : undefined,
      defectNotes: defectNotes.trim() || undefined,
      defectPhotos: defectPhotos.length > 0 ? defectPhotos : undefined,
    };

    setSubmitting(true);
    try {
      await apiRequest<VehicleInspection>("/api/v1/vehicle-inspections", {
        method: "POST",
        token,
        tenantId,
        body: payload,
      });
      Alert.alert("Submitted", "Vehicle inspection recorded.");
      onSubmitted();
    } catch (err) {
      Alert.alert(
        "Submission failed",
        err instanceof Error ? err.message : "Could not submit inspection."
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

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.topBar}>
        <Pressable onPress={onBack} hitSlop={8}>
          <Text style={styles.back}>← Back</Text>
        </Pressable>
        <Text style={styles.title}>New inspection</Text>
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Text style={styles.label}>Inspection type</Text>
      <View style={styles.row}>
        {(["PRE_TRIP", "POST_TRIP"] as InspectionType[]).map((type) => (
          <Pressable
            key={type}
            style={[
              styles.chip,
              inspectionType === type && styles.chipActive,
            ]}
            onPress={() => setInspectionType(type)}
          >
            <Text
              style={[
                styles.chipText,
                inspectionType === type && styles.chipTextActive,
              ]}
            >
              {INSPECTION_TYPE_LABELS[type]}
            </Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.label}>Vehicle</Text>
      <View style={styles.vehicleList}>
        {vehicles.map((v) => (
          <Pressable
            key={v.id}
            style={[
              styles.vehicleChip,
              vehicleId === v.id && styles.chipActive,
            ]}
            onPress={() => setVehicleId(v.id)}
          >
            <Text
              style={[
                styles.chipText,
                vehicleId === v.id && styles.chipTextActive,
              ]}
            >
              Unit {v.unitNumber}
              {v.licensePlate ? ` · ${v.licensePlate}` : ""}
            </Text>
          </Pressable>
        ))}
      </View>

      <CheckRow label="Tires OK" value={tiresOk} onChange={setTiresOk} />
      <CheckRow label="Brakes OK" value={brakesOk} onChange={setBrakesOk} />
      <CheckRow label="Lights OK" value={lightsOk} onChange={setLightsOk} />
      <CheckRow label="Fluids OK" value={fluidsOk} onChange={setFluidsOk} />

      {inspectionType === "POST_TRIP" ? (
        <>
          <Text style={styles.label}>Fuel level (optional)</Text>
          <TextInput
            style={styles.input}
            value={fuelLevel}
            onChangeText={setFuelLevel}
            placeholder="e.g. 3/4"
          />
        </>
      ) : null}

      <Text style={styles.label}>Odometer (miles)</Text>
      <TextInput
        style={styles.input}
        value={mileage}
        onChangeText={setMileage}
        keyboardType="number-pad"
        placeholder="e.g. 45230"
      />
      <Text style={styles.hint}>Enter the vehicle odometer reading in miles.</Text>

      <Text style={styles.label}>Notes (optional)</Text>
      <TextInput
        style={[styles.input, styles.textArea]}
        value={defectNotes}
        onChangeText={setDefectNotes}
        multiline
        placeholder="Observations, defects, or other notes…"
      />

      <View style={styles.photoHeader}>
        <Text style={styles.label}>Photos (optional)</Text>
        <Text style={styles.photoCount}>
          {defectPhotos.length}/{MAX_PHOTOS}
        </Text>
      </View>
      <View style={styles.photoRow}>
        {defectPhotos.map((photo, index) => (
          <View key={`${index}-${photo.slice(0, 24)}`} style={styles.photoThumbWrap}>
            <Image source={{ uri: photo }} style={styles.photoThumb} />
            <Pressable
              style={styles.photoRemove}
              onPress={() =>
                setDefectPhotos((current) => current.filter((_, i) => i !== index))
              }
            >
              <Text style={styles.photoRemoveText}>×</Text>
            </Pressable>
          </View>
        ))}
        {defectPhotos.length < MAX_PHOTOS ? (
          <Pressable style={styles.addPhotoBtn} onPress={() => void pickPhotos()}>
            <Text style={styles.addPhotoText}>+ Photo</Text>
          </Pressable>
        ) : null}
      </View>

      <Pressable
        style={[styles.submitBtn, submitting && styles.submitBtnDisabled]}
        disabled={submitting}
        onPress={() => void handleSubmit()}
      >
        <Text style={styles.submitText}>
          {submitting ? "Submitting…" : "Submit inspection"}
        </Text>
      </Pressable>
    </ScrollView>
  );
}

function CheckRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <View style={styles.checkRow}>
      <Text style={styles.checkLabel}>{label}</Text>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ true: colors.orange, false: colors.border }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  content: {
    padding: 20,
    paddingBottom: 40,
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 20,
    paddingTop: 40,
  },
  back: {
    color: colors.orange,
    fontWeight: "600",
    fontSize: 15,
  },
  title: {
    fontSize: 20,
    fontWeight: "700",
    color: colors.navy,
  },
  error: {
    color: colors.danger,
    marginBottom: 12,
    fontSize: 14,
  },
  label: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.muted,
    marginBottom: 8,
    marginTop: 12,
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  row: {
    flexDirection: "row",
    gap: 8,
  },
  chip: {
    flex: 1,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
    paddingVertical: 10,
    alignItems: "center",
  },
  chipActive: {
    backgroundColor: colors.navy,
    borderColor: colors.navy,
  },
  chipText: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.navy,
  },
  chipTextActive: {
    color: colors.white,
  },
  vehicleList: {
    gap: 8,
  },
  vehicleChip: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
    padding: 12,
  },
  checkRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.white,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginTop: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  checkLabel: {
    fontSize: 15,
    color: colors.navy,
    fontWeight: "500",
  },
  input: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  textArea: {
    minHeight: 90,
    textAlignVertical: "top",
  },
  hint: {
    fontSize: 12,
    color: colors.muted,
    marginTop: -4,
    marginBottom: 4,
  },
  photoHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 12,
  },
  photoCount: {
    fontSize: 12,
    color: colors.muted,
    fontWeight: "600",
  },
  photoRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  photoThumbWrap: {
    position: "relative",
  },
  photoThumb: {
    width: 72,
    height: 72,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  photoRemove: {
    position: "absolute",
    top: -6,
    right: -6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.navy,
    alignItems: "center",
    justifyContent: "center",
  },
  photoRemoveText: {
    color: colors.white,
    fontSize: 16,
    lineHeight: 18,
    fontWeight: "700",
  },
  addPhotoBtn: {
    width: 72,
    height: 72,
    borderRadius: 8,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.white,
  },
  addPhotoText: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.muted,
  },
  submitBtn: {
    marginTop: 24,
    backgroundColor: colors.orange,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: "center",
  },
  submitBtnDisabled: {
    opacity: 0.6,
  },
  submitText: {
    color: colors.white,
    fontWeight: "700",
    fontSize: 15,
  },
});
