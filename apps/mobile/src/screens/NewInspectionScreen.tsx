import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import { apiRequest } from "@/api/client";
import { VehicleScanModal } from "@/components/VehicleScanModal";
import {
  DEFAULT_INSPECTION_CHECKLIST,
  GAS_LEVEL_OPTIONS,
  INSPECTION_CHECKLIST_ITEMS,
  type GasLevel,
  type InspectionChecklistKey,
  type InspectionChecklistValues,
} from "@/constants/inspection-checklist";
import { colors } from "@/theme";
import type {
  InspectionType,
  SubmitInspectionPayload,
  VehicleInspection,
  VehicleLookupResult,
  VehicleOption,
} from "@/types/api";
import { matchVehicleIdFromScan } from "@/utils/vehicle-scan";
import { INSPECTION_TYPE_LABELS } from "@/types/api";

type NewInspectionScreenProps = {
  token: string;
  tenantId: string;
  inspectorName: string;
  onBack: () => void;
  onSubmitted: () => void;
};

const MAX_PHOTOS = 5;

export function NewInspectionScreen({
  token,
  tenantId,
  inspectorName,
  onBack,
  onSubmitted,
}: NewInspectionScreenProps) {
  const [vehicles, setVehicles] = useState<VehicleOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [vehicleId, setVehicleId] = useState("");
  const [inspectionType, setInspectionType] = useState<InspectionType>("PRE_TRIP");
  const [checklist, setChecklist] = useState<InspectionChecklistValues>({
    ...DEFAULT_INSPECTION_CHECKLIST,
  });
  const [fuelLevel, setFuelLevel] = useState<GasLevel>("FULL");
  const [mileage, setMileage] = useState("");
  const [defectNotes, setDefectNotes] = useState("");
  const [defectPhotos, setDefectPhotos] = useState<string[]>([]);
  const [dashLightsOn, setDashLightsOn] = useState(false);
  const [dashLightsNotes, setDashLightsNotes] = useState("");
  const [error, setError] = useState("");
  const [lookupNotice, setLookupNotice] = useState("");
  const [scanMode, setScanMode] = useState<"qr" | "vin" | null>(null);

  const selectedVehicle = useMemo(
    () => vehicles.find((vehicle) => vehicle.id === vehicleId) ?? null,
    [vehicleId, vehicles]
  );

  const inspectionDateLabel = useMemo(
    () =>
      new Date().toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      }),
    []
  );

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

  function setCheck(key: InspectionChecklistKey, passed: boolean) {
    setChecklist((current) => ({ ...current, [key]: passed }));
  }

  const applyVehicleMatch = useCallback((match: VehicleLookupResult) => {
    setVehicleId(match.id);
    setLookupNotice(`Vehicle selected: Unit ${match.unitNumber}`);
    setError("");
  }, []);

  const resolveVehicleFromScan = useCallback(
    async (raw: string) => {
      setError("");
      setLookupNotice("");

      const localId = matchVehicleIdFromScan(vehicles, raw);
      if (localId) {
        const local = vehicles.find((vehicle) => vehicle.id === localId);
        if (local) {
          applyVehicleMatch(local);
          return;
        }
      }

      try {
        const match = await apiRequest<VehicleLookupResult>(
          `/api/v1/vehicles/lookup?q=${encodeURIComponent(raw)}`,
          { token, tenantId }
        );
        applyVehicleMatch(match);
        if (!vehicles.some((vehicle) => vehicle.id === match.id)) {
          setVehicles((current) => [...current, { ...match, isActive: true }]);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Vehicle not found.");
      }
    },
    [applyVehicleMatch, tenantId, token, vehicles]
  );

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

    if (dashLightsOn && !dashLightsNotes.trim()) {
      Alert.alert("Dash lights", "Describe which dash warning lights are on.");
      return;
    }

    if (inspectionType === "PRE_TRIP" && !mileage.trim()) {
      Alert.alert("Mileage required", "Enter the odometer reading for pre-trip inspections.");
      return;
    }

    const parsedMileage = mileage.trim() ? Number.parseInt(mileage, 10) : undefined;
    if (mileage.trim() && Number.isNaN(parsedMileage)) {
      Alert.alert("Invalid mileage", "Enter a valid whole number for mileage.");
      return;
    }

    const payload: SubmitInspectionPayload = {
      vehicleId,
      inspectionType,
      fuelLevel,
      ...checklist,
      mileage: parsedMileage,
      defectNotes: defectNotes.trim() || undefined,
      defectPhotos: defectPhotos.length > 0 ? defectPhotos : undefined,
      dashLightsOn,
      dashLightsNotes: dashLightsOn ? dashLightsNotes.trim() : undefined,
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
    <>
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.topBar}>
        <Pressable onPress={onBack} hitSlop={8}>
          <Text style={styles.back}>← Back</Text>
        </Pressable>
        <Text style={styles.title}>Vehicle inspection</Text>
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <View style={styles.identityCard}>
        <View style={styles.identityCell}>
          <Text style={styles.identityLabel}>Name</Text>
          <Text style={styles.identityValue}>{inspectorName}</Text>
        </View>
        <View style={styles.identityCell}>
          <Text style={styles.identityLabel}>Date</Text>
          <Text style={styles.identityValue}>{inspectionDateLabel}</Text>
        </View>
        <View style={styles.identityCell}>
          <Text style={styles.identityLabel}>Vehicle ID</Text>
          <Text style={styles.identityValue}>
            {selectedVehicle?.unitNumber ?? "Select below"}
          </Text>
        </View>
      </View>

      <Text style={styles.label}>Inspection type</Text>
      <View style={styles.row}>
        {(["PRE_TRIP", "POST_TRIP"] as InspectionType[]).map((type) => (
          <Pressable
            key={type}
            style={[styles.chip, inspectionType === type && styles.chipActive]}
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

      <Text style={styles.label}>Vehicle ID</Text>
      <View style={styles.scanRow}>
        <Pressable style={styles.scanBtn} onPress={() => setScanMode("qr")}>
          <Text style={styles.scanBtnText}>Scan QR code</Text>
        </Pressable>
        <Pressable style={styles.scanBtn} onPress={() => setScanMode("vin")}>
          <Text style={styles.scanBtnText}>Scan VIN</Text>
        </Pressable>
      </View>
      {lookupNotice ? <Text style={styles.lookupNotice}>{lookupNotice}</Text> : null}
      <View style={styles.vehicleList}>
        {vehicles.map((v) => (
          <Pressable
            key={v.id}
            style={[styles.vehicleChip, vehicleId === v.id && styles.chipActive]}
            onPress={() => setVehicleId(v.id)}
          >
            <Text
              style={[styles.chipText, vehicleId === v.id && styles.chipTextActive]}
            >
              Unit {v.unitNumber}
              {v.licensePlate ? ` · ${v.licensePlate}` : ""}
            </Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.sectionTitle}>Gas Level</Text>
      <View style={styles.gasLevelRow}>
        {GAS_LEVEL_OPTIONS.map((option) => (
          <Pressable
            key={option.value}
            style={[
              styles.gasLevelChip,
              fuelLevel === option.value && styles.chipActive,
            ]}
            onPress={() => setFuelLevel(option.value)}
          >
            <Text
              style={[
                styles.chipText,
                fuelLevel === option.value && styles.chipTextActive,
              ]}
            >
              {option.label}
            </Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.sectionTitle}>Inspection checklist</Text>
      {INSPECTION_CHECKLIST_ITEMS.map((item) => (
        <ChecklistRow
          key={item.key}
          label={item.label}
          passed={checklist[item.key]}
          onPass={() => setCheck(item.key, true)}
          onFail={() => setCheck(item.key, false)}
        />
      ))}

      <Text style={styles.label}>
        Odometer / Mileage (miles){inspectionType === "PRE_TRIP" ? " *" : ""}
      </Text>
      {selectedVehicle?.currentMileage != null ? (
        <Text style={styles.hint}>
          Last recorded: {selectedVehicle.currentMileage.toLocaleString()} mi
        </Text>
      ) : null}
      <TextInput
        style={styles.input}
        value={mileage}
        onChangeText={setMileage}
        keyboardType="number-pad"
        placeholder={
          selectedVehicle?.currentMileage != null
            ? String(selectedVehicle.currentMileage)
            : "e.g. 45230"
        }
      />

      <Text style={styles.sectionTitle}>Are any lights on the dash?</Text>
      <View style={styles.row}>
        <Pressable
          style={[styles.chip, !dashLightsOn && styles.chipActive]}
          onPress={() => {
            setDashLightsOn(false);
            setDashLightsNotes("");
          }}
        >
          <Text style={[styles.chipText, !dashLightsOn && styles.chipTextActive]}>
            No
          </Text>
        </Pressable>
        <Pressable
          style={[styles.chip, dashLightsOn && styles.failChipActive]}
          onPress={() => setDashLightsOn(true)}
        >
          <Text style={[styles.chipText, dashLightsOn && styles.chipTextActive]}>
            Yes
          </Text>
        </Pressable>
      </View>
      {dashLightsOn ? (
        <>
          <Text style={styles.label}>If so, what lights?</Text>
          <TextInput
            style={styles.input}
            value={dashLightsNotes}
            onChangeText={setDashLightsNotes}
            placeholder="e.g. Check engine, tire pressure"
          />
        </>
      ) : null}

      <Text style={styles.label}>Any notes about the vehicle</Text>
      <TextInput
        style={[styles.input, styles.textArea]}
        value={defectNotes}
        onChangeText={setDefectNotes}
        multiline
        placeholder="General observations or issues…"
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

    <VehicleScanModal
      visible={scanMode !== null}
      mode={scanMode ?? "qr"}
      onClose={() => setScanMode(null)}
      onScan={(value) => void resolveVehicleFromScan(value)}
    />
    </>
  );
}

function ChecklistRow({
  label,
  passed,
  onPass,
  onFail,
}: {
  label: string;
  passed: boolean;
  onPass: () => void;
  onFail: () => void;
}) {
  return (
    <View style={styles.checklistRow}>
      <Text style={styles.checkLabel}>{label}</Text>
      <View style={styles.passFailRow}>
        <Pressable
          style={[styles.passFailBtn, passed && styles.passBtnActive]}
          onPress={onPass}
        >
          <Text style={[styles.passFailText, passed && styles.passFailTextActive]}>
            Pass
          </Text>
        </Pressable>
        <Pressable
          style={[styles.passFailBtn, !passed && styles.failBtnActive]}
          onPress={onFail}
        >
          <Text style={[styles.passFailText, !passed && styles.passFailTextActive]}>
            Fail
          </Text>
        </Pressable>
      </View>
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
  identityCard: {
    backgroundColor: colors.white,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    gap: 10,
    marginBottom: 4,
  },
  identityCell: {
    gap: 2,
  },
  identityLabel: {
    fontSize: 10,
    fontWeight: "700",
    color: colors.muted,
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  identityValue: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.navy,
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
  hint: {
    fontSize: 12,
    color: colors.muted,
    marginBottom: 6,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.navy,
    marginTop: 16,
    marginBottom: 4,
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
  failChipActive: {
    backgroundColor: colors.danger,
    borderColor: colors.danger,
  },
  chipText: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.navy,
  },
  chipTextActive: {
    color: colors.white,
  },
  scanRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 10,
  },
  scanBtn: {
    flex: 1,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.orange,
    backgroundColor: "#fff8f3",
    paddingVertical: 11,
    alignItems: "center",
  },
  scanBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.navy,
  },
  lookupNotice: {
    marginBottom: 10,
    fontSize: 13,
    fontWeight: "600",
    color: colors.navy,
  },
  vehicleList: {
    gap: 8,
  },
  gasLevelRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  gasLevelChip: {
    minWidth: "18%",
    flexGrow: 1,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
    paddingVertical: 10,
    alignItems: "center",
  },
  vehicleChip: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
    padding: 12,
  },
  checklistRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    backgroundColor: colors.white,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  checkLabel: {
    flex: 1,
    fontSize: 14,
    color: colors.navy,
    fontWeight: "500",
  },
  passFailRow: {
    flexDirection: "row",
    gap: 6,
  },
  passFailBtn: {
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: "#f1f5f9",
  },
  passBtnActive: {
    backgroundColor: "#dcfce7",
  },
  failBtnActive: {
    backgroundColor: "#fee2e2",
  },
  passFailText: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.muted,
  },
  passFailTextActive: {
    color: colors.navy,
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
