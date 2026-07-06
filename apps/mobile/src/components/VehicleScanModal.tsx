"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CameraView, useCameraPermissions } from "expo-camera";
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { colors } from "@/theme";

type VehicleScanModalProps = {
  visible: boolean;
  mode: "qr" | "vin";
  onClose: () => void;
  onScan: (value: string) => void;
};

export function VehicleScanModal({
  visible,
  mode,
  onClose,
  onScan,
}: VehicleScanModalProps) {
  const [permission, requestPermission] = useCameraPermissions();
  const [manualVin, setManualVin] = useState("");
  const handledRef = useRef(false);

  useEffect(() => {
    if (!visible) {
      handledRef.current = false;
      setManualVin("");
    }
  }, [visible]);

  const handleBarcode = useCallback(
    (data: string) => {
      if (!data.trim() || handledRef.current) return;
      handledRef.current = true;
      onScan(data.trim());
      onClose();
    },
    [onClose, onScan]
  );

  const title = mode === "qr" ? "Scan vehicle QR code" : "Scan VIN barcode";
  const hint =
    mode === "qr"
      ? "Point the camera at the QR sticker on the vehicle."
      : "Point the camera at the VIN barcode on the windshield or door jamb.";

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Pressable onPress={onClose} hitSlop={8}>
            <Text style={styles.close}>Close</Text>
          </Pressable>
          <Text style={styles.title}>{title}</Text>
          <View style={styles.headerSpacer} />
        </View>

        <Text style={styles.hint}>{hint}</Text>

        {!permission?.granted ? (
          <View style={styles.permissionBox}>
            <Text style={styles.permissionText}>
              Camera access is required to scan {mode === "qr" ? "QR codes" : "VIN barcodes"}.
            </Text>
            <Pressable style={styles.permissionBtn} onPress={() => void requestPermission()}>
              <Text style={styles.permissionBtnText}>Allow camera</Text>
            </Pressable>
          </View>
        ) : (
          <CameraView
            style={styles.camera}
            facing="back"
            barcodeScannerSettings={{
              barcodeTypes:
                mode === "qr"
                  ? ["qr"]
                  : ["code39", "code128", "pdf417", "datamatrix", "qr"],
            }}
            onBarcodeScanned={({ data }) => handleBarcode(data)}
          />
        )}

        {mode === "vin" ? (
          <View style={styles.manualBox}>
            <Text style={styles.manualLabel}>Or type the VIN</Text>
            <TextInput
              style={styles.manualInput}
              value={manualVin}
              onChangeText={setManualVin}
              autoCapitalize="characters"
              autoCorrect={false}
              placeholder="17-character VIN"
              maxLength={20}
            />
            <Pressable
              style={[
                styles.manualBtn,
                manualVin.trim().length < 11 && styles.manualBtnDisabled,
              ]}
              disabled={manualVin.trim().length < 11}
              onPress={() => handleBarcode(manualVin)}
            >
              <Text style={styles.manualBtnText}>Use VIN</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.navy,
    paddingTop: 56,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    marginBottom: 8,
  },
  close: {
    color: colors.orange,
    fontWeight: "600",
    fontSize: 15,
  },
  title: {
    color: colors.white,
    fontSize: 16,
    fontWeight: "700",
  },
  headerSpacer: {
    width: 48,
  },
  hint: {
    color: "#cbd5e1",
    fontSize: 13,
    textAlign: "center",
    paddingHorizontal: 24,
    marginBottom: 12,
  },
  camera: {
    flex: 1,
    marginHorizontal: 16,
    borderRadius: 12,
    overflow: "hidden",
  },
  permissionBox: {
    flex: 1,
    marginHorizontal: 16,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.08)",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 16,
  },
  permissionText: {
    color: colors.white,
    textAlign: "center",
    fontSize: 14,
    lineHeight: 20,
  },
  permissionBtn: {
    backgroundColor: colors.orange,
    borderRadius: 10,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  permissionBtnText: {
    color: colors.white,
    fontWeight: "700",
    fontSize: 14,
  },
  manualBox: {
    padding: 16,
    gap: 8,
  },
  manualLabel: {
    color: colors.white,
    fontSize: 13,
    fontWeight: "600",
  },
  manualInput: {
    backgroundColor: colors.white,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: colors.navy,
  },
  manualBtn: {
    backgroundColor: colors.orange,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
  },
  manualBtnDisabled: {
    opacity: 0.5,
  },
  manualBtnText: {
    color: colors.white,
    fontWeight: "700",
    fontSize: 14,
  },
});
