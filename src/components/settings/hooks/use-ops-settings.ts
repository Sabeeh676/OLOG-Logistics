"use client";

import { useCallback, useState } from "react";
import { apiClient } from "@/lib/api/client";
import type { OpsSettingsRecord } from "@/lib/ops-settings/types";

export function useOpsSettings(initial: OpsSettingsRecord) {
  const [settings, setSettings] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const save = useCallback(
    async (patch: Record<string, unknown>, successMessage = "Saved.") => {
      setSaving(true);
      setMessage("");
      setError("");
      try {
        const updated = await apiClient<OpsSettingsRecord>("/api/v1/ops-settings", {
          method: "PATCH",
          body: JSON.stringify(patch),
        });
        setSettings(updated);
        setMessage(successMessage);
        return updated;
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not save.");
        return null;
      } finally {
        setSaving(false);
      }
    },
    []
  );

  return { settings, setSettings, saving, message, error, save };
}