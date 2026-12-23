"use client";

import { useMemo, useRef, useState } from "react";
import {
  SettingsCard,
  SettingsField,
  SettingsInput,
  SettingsSaveRow,
} from "@/components/settings/shell/settings-ui";
import type {
  AutoCoachingTypeRecord,
  PerformanceCoachingSettings,
} from "@/lib/ops-settings/types";
import { cn } from "@/lib/utils";

type ActiveField = "subject" | "body";

function fieldClass(mono = false) {
  return cn(
    "w-full rounded-lg border border-border bg-white px-3 py-2 text-sm text-navy shadow-sm",
    mono && "font-mono",
    "focus:border-orange focus:outline-none focus:ring-2 focus:ring-orange/20"
  );
}

function insertAtCursor(
  element: HTMLTextAreaElement | HTMLInputElement,
  token: string
) {
  const start = element.selectionStart ?? element.value.length;
  const end = element.selectionEnd ?? start;
  const next = element.value.slice(0, start) + token + element.value.slice(end);
  element.value = next;
  const caret = start + token.length;
  element.setSelectionRange(caret, caret);
  element.focus();
  return next;
}

export function AutoCoachingTab({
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
  onSave: (payload: PerformanceCoachingSettings, successMessage: string) => void;
}) {
  const auto = coaching.autoCoaching;
  const activeTypes = useMemo(
    () => auto.types.filter((row) => !row.archived),
    [auto.types]
  );
  const [selectedId, setSelectedId] = useState<string>(
    activeTypes[0]?.id ?? "customer-feedback"
  );
  const [activeField, setActiveField] = useState<ActiveField>("body");
  const [editHeader, setEditHeader] = useState(false);
  const subjectRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  const selected =
    activeTypes.find((row) => row.id === selectedId) ?? activeTypes[0] ?? null;

  function patchAuto(patch: Partial<typeof auto>) {
    setCoaching({
      ...coaching,
      autoCoaching: { ...auto, ...patch },
    });
  }

  function patchType(id: string, patch: Partial<AutoCoachingTypeRecord>) {
    patchAuto({
      types: auto.types.map((row) => (row.id === id ? { ...row, ...patch } : row)),
    });
  }

  function insertTag(tag: string) {
    if (!selected) return;
    const token = `{{${tag}}}`;
    if (activeField === "subject" && subjectRef.current) {
      const next = insertAtCursor(subjectRef.current, token);
      patchType(selected.id, { subjectTemplate: next });
    } else if (bodyRef.current) {
      const next = insertAtCursor(bodyRef.current, token);
      patchType(selected.id, { bodyTemplate: next });
    }
  }

  function addType() {
    const id = crypto.randomUUID();
    const nextTypes = [
      ...auto.types,
      {
        id,
        name: "New coaching type",
        builtIn: false,
        archived: false,
        automaticEnabled: true,
        manualEnabled: false,
        severityLabel: "Written Warning",
        bottomN: 10,
        subjectTemplate: "{{week_label}} - Coaching",
        bodyTemplate: "Hi {{employee_name}},\n\n",
        availableTags: ["employee_name", "week_label", "company_name"],
      },
    ];
    patchAuto({ types: nextTypes });
    setSelectedId(id);
  }

  function removeSelected() {
    if (!selected) return;
    const nextTypes = selected.builtIn
      ? auto.types.map((row) =>
          row.id === selected.id ? { ...row, archived: true } : row
        )
      : auto.types.filter((row) => row.id !== selected.id);
    const next: PerformanceCoachingSettings = {
      ...coaching,
      autoCoaching: { ...auto, types: nextTypes },
    };
    setCoaching(next);
    const remaining = nextTypes.filter((row) => !row.archived);
    setSelectedId(remaining[0]?.id ?? "");
    onSave(next, "Coaching type removed.");
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(240px,280px)_1fr]">
      <div className="space-y-4">
        <SettingsCard title="CC emails" description="One per line — CC'd on all.">
          <textarea
            rows={5}
            className={fieldClass(true)}
            placeholder={"manager@co.com\nhr@co.com"}
            value={auto.ccEmails}
            onChange={(e) => patchAuto({ ccEmails: e.target.value })}
          />
          <SettingsBlock className="mt-4">
            <SettingsSaveRow
              saving={saving}
              message={message}
              error={error}
              label="Save all"
              onSave={() => onSave(coaching, "Auto coaching saved.")}
            />
          </SettingsBlock>
        </SettingsCard>

        <SettingsCard title="Coaching types">
          <ul className="space-y-1">
            {activeTypes.map((row) => (
              <li key={row.id}>
                <div
                  className={cn(
                    "flex items-center gap-1 rounded-lg border px-2 py-1.5",
                    selected?.id === row.id
                      ? "border-orange/40 bg-orange/5"
                      : "border-transparent hover:bg-muted/40"
                  )}
                >
                  <button
                    type="button"
                    className={cn(
                      "min-w-0 flex-1 truncate text-left text-sm font-medium",
                      selected?.id === row.id ? "text-orange" : "text-navy"
                    )}
                    onClick={() => setSelectedId(row.id)}
                  >
                    {row.name}
                  </button>
                  <ToggleAm
                    label="A"
                    title="Automatic coaching"
                    active={row.automaticEnabled}
                    onClick={() =>
                      patchType(row.id, { automaticEnabled: !row.automaticEnabled })
                    }
                  />
                  <ToggleAm
                    label="M"
                    title="Manual coaching"
                    active={row.manualEnabled}
                    onClick={() => patchType(row.id, { manualEnabled: !row.manualEnabled })}
                  />
                </div>
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="mt-3 w-full rounded-lg border border-dashed border-border py-2.5 text-sm font-medium text-navy hover:bg-muted/30"
            onClick={addType}
          >
            + Add coaching type
          </button>
        </SettingsCard>
      </div>

      {selected ? (
        <SettingsCard className="overflow-hidden p-0">
          <header className="bg-navy px-5 py-4 text-white">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wide text-orange">
                  {selected.name}
                </p>
                <p className="mt-1 text-sm text-white/90">
                  {selected.name} · {selected.severityLabel}
                </p>
              </div>
              <button
                type="button"
                className="rounded-lg border border-white/30 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
                onClick={() => setEditHeader((v) => !v)}
              >
                {editHeader ? "Done" : "Edit settings"}
              </button>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-white/70">
                Bottom N
              </span>
              {editHeader ? (
                <SettingsInput
                  type="number"
                  min={1}
                  className="max-w-[80px] border-white/20 bg-white/10 text-white"
                  value={selected.bottomN}
                  onChange={(e) =>
                    patchType(selected.id, { bottomN: Number(e.target.value) || 1 })
                  }
                />
              ) : (
                <span className="rounded bg-white/10 px-2 py-1 text-sm font-semibold">
                  {selected.bottomN}
                </span>
              )}
              {editHeader ? (
                <SettingsInput
                  className="max-w-[200px] border-white/20 bg-white/10 text-white"
                  value={selected.severityLabel}
                  onChange={(e) =>
                    patchType(selected.id, { severityLabel: e.target.value })
                  }
                />
              ) : null}
            </div>
          </header>

          <div className="space-y-5 px-5 py-4">
            {selected.builtIn ? null : (
              <SettingsField label="Name">
                <SettingsInput
                  value={selected.name}
                  onChange={(e) => patchType(selected.id, { name: e.target.value })}
                />
              </SettingsField>
            )}

            <SettingsField label="Subject line">
              <input
                ref={subjectRef}
                className={fieldClass(true)}
                value={selected.subjectTemplate}
                onFocus={() => setActiveField("subject")}
                onChange={(e) =>
                  patchType(selected.id, { subjectTemplate: e.target.value })
                }
              />
            </SettingsField>

            <SettingsField label="Email body">
              <textarea
                ref={bodyRef}
                rows={14}
                className={fieldClass(true)}
                value={selected.bodyTemplate}
                onFocus={() => setActiveField("body")}
                onChange={(e) =>
                  patchType(selected.id, { bodyTemplate: e.target.value })
                }
              />
              <p className="mt-1 text-xs text-muted-foreground">
                Click a tag to insert at cursor. Active field:{" "}
                <span className="font-medium text-navy">{activeField}</span>
              </p>
            </SettingsField>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Available tags
              </p>
              <SettingsBlock className="flex flex-wrap gap-2">
                {selected.availableTags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    className="rounded-full bg-navy px-2.5 py-1 text-xs font-medium text-white hover:bg-navy/90"
                    onClick={() => insertTag(tag)}
                  >
                    {`{{${tag}}}`}
                  </button>
                ))}
              </SettingsBlock>
            </div>

            <SettingsBlock className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
              <SettingsSaveRow
                saving={saving}
                message={message}
                error={error}
                label="Save message"
                onSave={() => onSave(coaching, "Message saved.")}
              />
              <button
                type="button"
                className="text-sm font-medium text-red-600 hover:underline"
                onClick={removeSelected}
              >
                Remove
              </button>
            </SettingsBlock>
          </div>
        </SettingsCard>
      ) : (
        <SettingsCard>
          <p className="text-sm text-muted-foreground">
            Add a coaching type or restore a removed built-in type from defaults.
          </p>
        </SettingsCard>
      )}
    </div>
  );
}

function ToggleAm({
  label,
  title,
  active,
  onClick,
}: {
  label: string;
  title: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      title={title}
      className={cn(
        "flex h-7 w-7 shrink-0 items-center justify-center rounded text-xs font-bold",
        active ? "bg-sky-600 text-white" : "bg-sky-100 text-sky-800"
      )}
      onClick={onClick}
    >
      {label}
    </button>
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