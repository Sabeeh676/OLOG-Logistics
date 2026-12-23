"use client";

import { useMemo, useRef, useState } from "react";
import {
  SettingsCard,
  SettingsField,
  SettingsInput,
  SettingsSaveRow,
  SettingsSelect,
} from "@/components/settings/shell/settings-ui";
import { apiClient } from "@/lib/api/client";
import {
  COACHING_VIDEO_GROUP_ORDER,
  coachingVideoGroupLabel,
} from "@/lib/ops-settings/coaching-videos-defaults";
import type {
  CoachingVideoGroupId,
  CoachingVideoLocale,
  CoachingVideoSlotRecord,
  OpsSettingsRecord,
  PerformanceCoachingSettings,
} from "@/lib/ops-settings/types";
import { cn } from "@/lib/utils";

function groupCounts(slots: CoachingVideoSlotRecord[]) {
  const en = slots.filter((s) => s.enStoragePath).length;
  const es = slots.filter((s) => s.esStoragePath).length;
  return { en, es, total: slots.length };
}

function countLabel(slots: CoachingVideoSlotRecord[]) {
  const { en, es, total } = groupCounts(slots);
  return `EN ${en}/${total} · ES ${es}/${total}`;
}

export function CoachingVideosTab({
  coaching,
  setCoaching,
  saving,
  message,
  error,
  onSave,
}: {
  coaching: PerformanceCoachingSettings;
  setCoaching: (next: PerformanceCoachingSettings) => void;
  saving: boolean;
  message: string;
  error: string;
  onSave: (
    payload: PerformanceCoachingSettings,
    successMessage: string
  ) => void | Promise<unknown>;
}) {
  const videos = coaching.coachingVideos;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadTarget, setUploadTarget] = useState<{
    slotId: string;
    locale: CoachingVideoLocale;
  } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [customLabel, setCustomLabel] = useState("");
  const [customGroup, setCustomGroup] = useState<CoachingVideoGroupId>("other");
  const [customMatch, setCustomMatch] = useState("");

  const activeSlots = useMemo(
    () => videos.slots.filter((row) => !row.archived),
    [videos.slots]
  );

  const slotsByGroup = useMemo(() => {
    const map = new Map<CoachingVideoGroupId, CoachingVideoSlotRecord[]>();
    for (const groupId of COACHING_VIDEO_GROUP_ORDER) {
      map.set(
        groupId,
        activeSlots.filter((row) => row.groupId === groupId)
      );
    }
    return map;
  }, [activeSlots]);

  function patchVideos(patch: Partial<typeof videos>) {
    setCoaching({
      ...coaching,
      coachingVideos: { ...videos, ...patch },
    });
  }

  function openUpload(slotId: string, locale: CoachingVideoLocale) {
    setUploadError("");
    setUploadTarget({ slotId, locale });
    fileInputRef.current?.click();
  }

  async function handleFile(file: File) {
    if (!uploadTarget) return;
    const allowed =
      file.type.startsWith("video/") ||
      /\.(mp4|webm|mov)$/i.test(file.name);
    if (!allowed) {
      setUploadError("Choose an MP4, WebM, or MOV video.");
      return;
    }
    setUploading(true);
    setUploadError("");
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("Could not read file."));
        reader.readAsDataURL(file);
      });

      await apiClient<{ slot: CoachingVideoSlotRecord }>(
        "/api/v1/performance/coaching-videos/upload",
        {
          method: "POST",
          body: JSON.stringify({
            slotId: uploadTarget.slotId,
            locale: uploadTarget.locale,
            fileName: file.name,
            contentBase64: dataUrl,
          }),
        }
      );

      const refreshed = await apiClient<OpsSettingsRecord>("/api/v1/ops-settings");
      setCoaching(refreshed.performanceCoaching);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
      setUploadTarget(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function addCustomSlot() {
    const label = customLabel.trim();
    if (!label) return;
    const id = crypto.randomUUID();
    patchVideos({
      slots: [
        ...videos.slots,
        {
          id,
          groupId: customGroup,
          label,
          builtIn: false,
          archived: false,
          autoMatchReason: customMatch.trim() || null,
          enFileName: null,
          enStoragePath: null,
          esFileName: null,
          esStoragePath: null,
        },
      ],
    });
    setCustomLabel("");
    setCustomMatch("");
    void onSave(
      {
        ...coaching,
        coachingVideos: {
          ...videos,
          slots: [
            ...videos.slots,
            {
              id,
              groupId: customGroup,
              label,
              builtIn: false,
              archived: false,
              autoMatchReason: customMatch.trim() || null,
              enFileName: null,
              enStoragePath: null,
              esFileName: null,
              esStoragePath: null,
            },
          ],
        },
      },
      "Video slot added."
    );
  }

  return (
    <div className="space-y-6">
      <input
        ref={fileInputRef}
        type="file"
        accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void handleFile(file);
        }}
      />

      <SettingsCard>
        <label className="flex cursor-pointer items-start gap-3 border-b border-border pb-4">
          <input
            type="checkbox"
            className="mt-1"
            checked={videos.requireAcknowledgeAndWatch}
            onChange={(e) =>
              patchVideos({ requireAcknowledgeAndWatch: e.target.checked })
            }
          />
          <span className="text-sm text-navy">
            Require drivers to acknowledge coachings &amp; watch videos in the app
          </span>
        </label>
        <label className="mt-4 flex cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            className="mt-1"
            checked={videos.hardBlockAfter48Hours}
            onChange={(e) => patchVideos({ hardBlockAfter48Hours: e.target.checked })}
          />
          <span className="text-sm text-navy">
            Hard-block after 48 hours (off = drivers can always choose &quot;Watch
            later&quot;)
          </span>
        </label>
        <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
          Turn on acknowledgment only after drivers have the updated mobile app.
          Hard-block prevents using the app when assigned videos are not watched
          by the deadline.
        </p>
        <SettingsBlock className="mt-4">
          <SettingsSaveRow
            saving={saving}
            message={message}
            error={error}
            label="Save video settings"
            onSave={() => onSave(coaching, "Coaching video settings saved.")}
          />
        </SettingsBlock>
      </SettingsCard>

      {uploadError ? (
        <p className="text-sm text-red-600">{uploadError}</p>
      ) : null}
      {uploading ? (
        <p className="text-sm text-muted-foreground">Uploading video…</p>
      ) : null}

      {COACHING_VIDEO_GROUP_ORDER.map((groupId) => {
        const groupSlots = slotsByGroup.get(groupId) ?? [];
        if (groupSlots.length === 0) return null;

        return (
          <SettingsCard
            key={groupId}
            title={
              groupSlots.length > 0
                ? `${coachingVideoGroupLabel(groupId)} — ${countLabel(groupSlots)}`
                : coachingVideoGroupLabel(groupId)
            }
          >
            {groupSlots.length === 0 ? (
              <p className="text-sm text-muted-foreground">No slots in this group yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
                      <th className="pb-2 pr-4 font-semibold">Topic</th>
                      <th className="pb-2 px-2 font-semibold">English</th>
                      <th className="pb-2 pl-2 font-semibold">Español</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {groupSlots.map((slot) => (
                      <tr key={slot.id}>
                        <td className="py-3 pr-4 font-medium text-navy">
                          {slot.label}
                          {slot.autoMatchReason ? (
                            <span className="mt-0.5 block text-xs font-normal text-muted-foreground">
                              Match: {slot.autoMatchReason}
                            </span>
                          ) : null}
                        </td>
                        <LocaleCell
                          slot={slot}
                          locale="en"
                          onUpload={() => openUpload(slot.id, "en")}
                        />
                        <LocaleCell
                          slot={slot}
                          locale="es"
                          onUpload={() => openUpload(slot.id, "es")}
                        />
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SettingsCard>
        );
      })}

      <SettingsCard title="Add custom video slot">
        <SettingsBlock className="grid gap-4 md:grid-cols-3">
          <SettingsField label="Label" hint="e.g. Station parking rules">
            <SettingsInput
              placeholder="Label (e.g. Station parking rules)"
              value={customLabel}
              onChange={(e) => setCustomLabel(e.target.value)}
            />
          </SettingsField>
          <SettingsField label="Group">
            <SettingsSelect
              value={customGroup}
              onChange={(e) =>
                setCustomGroup(e.target.value as CoachingVideoGroupId)
              }
            >
              {COACHING_VIDEO_GROUP_ORDER.map((id) => (
                <option key={id} value={id}>
                  {coachingVideoGroupLabel(id)}
                </option>
              ))}
            </SettingsSelect>
          </SettingsField>
          <SettingsField
            label="Auto-match reason text"
            hint="Optional — match coaching reason text"
          >
            <SettingsInput
              placeholder="Auto-match reason text (optional)"
              value={customMatch}
              onChange={(e) => setCustomMatch(e.target.value)}
            />
          </SettingsField>
        </SettingsBlock>
        <button
          type="button"
          className="mt-4 rounded-lg border border-border bg-white px-4 py-2 text-sm font-semibold text-navy hover:bg-muted/30"
          onClick={addCustomSlot}
        >
          Add slot
        </button>
      </SettingsCard>
    </div>
  );
}

function LocaleCell({
  slot,
  locale,
  onUpload,
}: {
  slot: CoachingVideoSlotRecord;
  locale: CoachingVideoLocale;
  onUpload: () => void;
}) {
  const fileName = locale === "en" ? slot.enFileName : slot.esFileName;
  const hasFile = Boolean(locale === "en" ? slot.enStoragePath : slot.esStoragePath);

  return (
    <td className="px-2 py-3 align-top">
      <p className="text-xs text-muted-foreground">
        {locale === "en" ? "English" : "Español"}
      </p>
      <p className={cn("text-sm", hasFile ? "text-navy" : "text-muted-foreground")}>
        {hasFile ? fileName : "None"}
      </p>
      {hasFile ? (
        <a
          href={`/api/v1/performance/coaching-videos/file?slot=${encodeURIComponent(slot.id)}&locale=${locale}`}
          target="_blank"
          rel="noreferrer"
          className="mt-1 block text-xs font-medium text-orange hover:underline"
        >
          View
        </a>
      ) : null}
      <button
        type="button"
        className="mt-2 rounded border border-border bg-white px-3 py-1 text-xs font-medium text-navy hover:bg-muted/40"
        onClick={onUpload}
      >
        Upload
      </button>
    </td>
  );
}

function SettingsBlock({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return <div className={className}>{children}</div>;
}