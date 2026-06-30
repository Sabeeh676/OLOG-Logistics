import { useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import { apiRequest } from "@/api/client";
import { SignaturePad } from "@/components/SignaturePad";
import { colors } from "@/theme";
import type { Task } from "@/types/api";

type TaskCompleteModalProps = {
  visible: boolean;
  task: Task | null;
  token: string;
  tenantId: string;
  onClose: () => void;
  onCompleted: (task: Task) => void;
};

export function TaskCompleteModal({
  visible,
  task,
  token,
  tenantId,
  onClose,
  onCompleted,
}: TaskCompleteModalProps) {
  const [notes, setNotes] = useState("");
  const [signature, setSignature] = useState<string | null>(null);
  const [photos, setPhotos] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const reset = () => {
    setNotes("");
    setSignature(null);
    setPhotos([]);
    setError("");
  };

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
      selectionLimit: Math.max(1, 5 - photos.length),
    });

    if (result.canceled) return;

    const next = result.assets
      .filter((asset) => asset.base64)
      .map(
        (asset) =>
          `data:${asset.mimeType ?? "image/jpeg"};base64,${asset.base64}`
      );

    setPhotos((current) => [...current, ...next].slice(0, 5));
  };

  const submit = async () => {
    if (!task) return;
    setSubmitting(true);
    setError("");
    try {
      const data = await apiRequest<{ task: Task; message: string }>(
        `/api/v1/tasks/${task.id}/complete`,
        {
          method: "POST",
          token,
          tenantId,
          body: {
            completionNotes: notes.trim() || undefined,
            signatureDataUrl: signature ?? undefined,
            photos: photos.length > 0 ? photos : undefined,
          },
        }
      );
      onCompleted(data.task);
      reset();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to complete task.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <Text style={styles.title}>Complete task</Text>
        <Text style={styles.subtitle}>{task?.title}</Text>

        <Text style={styles.label}>Completion notes</Text>
        <TextInput
          value={notes}
          onChangeText={setNotes}
          placeholder="What was done?"
          multiline
          style={styles.input}
        />

        <Text style={styles.label}>Photos (optional)</Text>
        <Pressable style={styles.secondaryBtn} onPress={() => void pickPhotos()}>
          <Text style={styles.secondaryBtnText}>
            Add photos ({photos.length}/5)
          </Text>
        </Pressable>

        <Text style={styles.label}>Signature (optional)</Text>
        <SignaturePad onChange={setSignature} />

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <View style={styles.actions}>
          <Pressable
            style={styles.primaryBtn}
            disabled={submitting}
            onPress={() => void submit()}
          >
            {submitting ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <Text style={styles.primaryBtnText}>Submit completion</Text>
            )}
          </Pressable>
          <Pressable
            style={styles.cancelBtn}
            onPress={() => {
              reset();
              onClose();
            }}
          >
            <Text style={styles.cancelBtnText}>Cancel</Text>
          </Pressable>
        </View>
      </ScrollView>
    </Modal>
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
  title: {
    fontSize: 22,
    fontWeight: "700",
    color: colors.navy,
  },
  subtitle: {
    marginTop: 6,
    fontSize: 14,
    color: colors.muted,
  },
  label: {
    marginTop: 18,
    marginBottom: 8,
    fontSize: 14,
    fontWeight: "600",
    color: colors.navy,
  },
  input: {
    minHeight: 90,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    padding: 12,
    backgroundColor: colors.white,
    textAlignVertical: "top",
    color: colors.navy,
  },
  secondaryBtn: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    padding: 14,
    backgroundColor: colors.white,
    alignItems: "center",
  },
  secondaryBtnText: {
    fontWeight: "600",
    color: colors.navy,
  },
  error: {
    marginTop: 12,
    color: colors.danger,
    fontSize: 14,
  },
  actions: {
    marginTop: 24,
    gap: 10,
  },
  primaryBtn: {
    backgroundColor: colors.success,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: "center",
  },
  primaryBtnText: {
    color: colors.white,
    fontWeight: "700",
    fontSize: 15,
  },
  cancelBtn: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: "center",
    backgroundColor: colors.white,
  },
  cancelBtnText: {
    color: colors.navy,
    fontWeight: "600",
  },
});
