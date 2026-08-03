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
import * as ImagePicker from "expo-image-picker";
import { apiRequest } from "@/api/client";
import { ScreenHeader } from "@/components/ScreenHeader";
import { colors } from "@/theme";
import type { OnboardingPayload, SessionUser } from "@/types/api";

type OnboardingScreenProps = {
  token: string;
  tenantId: string;
  user: SessionUser;
};

function formatStatus(status: string) {
  return status.replace(/_/g, " ");
}

export function OnboardingScreen({ token, tenantId, user }: OnboardingScreenProps) {
  const [data, setData] = useState<OnboardingPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const [signatures, setSignatures] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const payload = await apiRequest<OnboardingPayload>("/api/v1/hr/onboarding/me", {
        token,
        tenantId,
      });
      setData(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load onboarding.");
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

  async function uploadForItem(itemId: string, requirementTitle: string, category: string | null) {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setError("Photo library permission is required to upload documents.");
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.8,
      base64: true,
    });

    if (result.canceled || !result.assets[0]?.base64 || !data) return;

    const asset = result.assets[0];
    const contentBase64 = `data:${asset.mimeType ?? "image/jpeg"};base64,${asset.base64}`;

    setBusyItemId(itemId);
    setError("");
    try {
      const doc = await apiRequest<{ id: string }>(
        `/api/v1/hr/employees/${data.employeeId}/documents`,
        {
          method: "POST",
          token,
          tenantId,
          body: {
            title: requirementTitle,
            category:
              category &&
              [
                "TAX",
                "ID",
                "CONTRACT",
                "CERTIFICATION",
                "POLICY",
                "DRIVER_LICENSE_FRONT",
                "DRIVER_LICENSE_BACK",
                "SSN_CARD",
                "OTHER",
              ].includes(category)
                ? category
                : "OTHER",
            fileName: asset.fileName ?? "document.jpg",
            contentBase64,
            onboardingItemId: itemId,
          },
        }
      );

      const item = data.items.find((row) => row.id === itemId);
      if (item && !item.requirement.requiresSignature) {
        await apiRequest(`/api/v1/hr/onboarding/me/items/${itemId}/complete`, {
          method: "POST",
          token,
          tenantId,
          body: { documentId: doc.id },
        });
        setNotice("Step completed.");
      } else {
        setNotice("Photo uploaded. Add your signature to finish.");
      }

      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setBusyItemId(null);
    }
  }

  async function completeSignature(itemId: string) {
    const signatureText = signatures[itemId]?.trim();
    if (!signatureText) {
      setError("Type your full legal name to acknowledge.");
      return;
    }

    const item = data?.items.find((row) => row.id === itemId);
    if (!item) return;

    setBusyItemId(itemId);
    setError("");
    try {
      await apiRequest(`/api/v1/hr/onboarding/me/items/${itemId}/complete`, {
        method: "POST",
        token,
        tenantId,
        body: {
          signatureName: user.name,
          signatureText,
          documentId: item.document?.id,
        },
      });
      setNotice("Step completed.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not complete step.");
    } finally {
      setBusyItemId(null);
    }
  }

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.orange} />
      </View>
    );
  }

  const allDone =
    data?.onboardingStatus === "COMPLETE" || data?.onboardingStatus === "WAIVED";

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
    >
      <ScreenHeader
        title="Onboarding"
        subtitle="Complete required documents before your first shift"
      />

      {data && (
        <View style={[styles.statusBanner, allDone ? styles.statusDone : styles.statusPending]}>
          <Text style={styles.statusText}>Status: {formatStatus(data.onboardingStatus)}</Text>
        </View>
      )}

      {notice ? <Text style={styles.notice}>{notice}</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}

      {data?.items.map((item) => {
        const done = item.status === "COMPLETED" || item.status === "WAIVED";
        const busy = busyItemId === item.id;

        return (
          <View key={item.id} style={styles.card}>
            <Text style={styles.cardTitle}>{item.requirement.title}</Text>
            {item.requirement.description ? (
              <Text style={styles.cardBody}>{item.requirement.description}</Text>
            ) : null}
            <Text style={styles.cardMeta}>{formatStatus(item.status)}</Text>

            {!done && item.requirement.requiresUpload && !item.document ? (
              <Pressable
                style={styles.primaryButton}
                disabled={busy}
                onPress={() =>
                  void uploadForItem(
                    item.id,
                    item.requirement.title,
                    item.requirement.documentCategory
                  )
                }
              >
                {busy ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.primaryButtonText}>Upload photo / scan</Text>
                )}
              </Pressable>
            ) : null}

            {!done && item.requirement.requiresSignature ? (
              <View style={styles.signatureBlock}>
                <Text style={styles.label}>Type your full legal name</Text>
                <TextInput
                  value={signatures[item.id] ?? ""}
                  onChangeText={(value) =>
                    setSignatures((current) => ({ ...current, [item.id]: value }))
                  }
                  placeholder={user.name}
                  style={styles.input}
                />
                <Pressable
                  style={[
                    styles.secondaryButton,
                    (busy || (item.requirement.requiresUpload && !item.document)) &&
                      styles.buttonDisabled,
                  ]}
                  disabled={busy || (item.requirement.requiresUpload && !item.document)}
                  onPress={() => void completeSignature(item.id)}
                >
                  <Text style={styles.secondaryButtonText}>Acknowledge & sign</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.canvas },
  content: { padding: 16, paddingBottom: 40 },
  centered: { flex: 1, alignItems: "center", justifyContent: "center" },
  statusBanner: {
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  statusDone: { backgroundColor: "#dcfce7" },
  statusPending: { backgroundColor: "#fef3c7" },
  statusText: { fontSize: 14, fontWeight: "600", color: colors.navy },
  notice: {
    marginBottom: 8,
    padding: 10,
    borderRadius: 8,
    backgroundColor: "#dcfce7",
    color: "#166534",
    fontSize: 13,
  },
  error: {
    marginBottom: 8,
    padding: 10,
    borderRadius: 8,
    backgroundColor: "#fee2e2",
    color: "#b91c1c",
    fontSize: 13,
  },
  card: {
    backgroundColor: "#fff",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    marginBottom: 12,
  },
  cardTitle: { fontSize: 16, fontWeight: "700", color: colors.navy },
  cardBody: { marginTop: 6, fontSize: 14, color: colors.muted },
  cardMeta: { marginTop: 8, fontSize: 12, color: colors.muted },
  primaryButton: {
    marginTop: 12,
    backgroundColor: colors.navy,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
  },
  primaryButtonText: { color: "#fff", fontWeight: "600", fontSize: 14 },
  secondaryButton: {
    marginTop: 10,
    backgroundColor: colors.orange,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
  },
  secondaryButtonText: { color: "#fff", fontWeight: "600", fontSize: 14 },
  buttonDisabled: { opacity: 0.5 },
  signatureBlock: { marginTop: 12 },
  label: { fontSize: 13, fontWeight: "600", color: colors.navy, marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    backgroundColor: "#fff",
  },
});
