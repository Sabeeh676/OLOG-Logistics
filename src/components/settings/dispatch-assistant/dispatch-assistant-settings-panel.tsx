"use client";

import { useState } from "react";
import { useOpsSettings } from "@/components/settings/hooks/use-ops-settings";
import {
  SettingsCard,
  SettingsField,
  SettingsInput,
  SettingsPageHeader,
  SettingsSaveRow,
  SettingsSelect,
} from "@/components/settings/shell/settings-ui";
import { DISPATCH_INTEGRATION_OPTIONS } from "@/lib/ops-settings/dispatch-assistant-defaults";
import type {
  DispatchAssistantMessageTemplate,
  DispatchAssistantPlaybookEntry,
  DispatchAssistantSettings,
  OpsSettingsRecord,
} from "@/lib/ops-settings/types";
import { cn } from "@/lib/utils";

type EmployeeRow = { id: string; name: string };

function textareaClass() {
  return cn(
    "w-full rounded-lg border border-border bg-white px-3 py-2 text-sm text-navy shadow-sm",
    "focus:border-orange focus:outline-none focus:ring-2 focus:ring-orange/20"
  );
}

export function DispatchAssistantSettingsPanel({
  initial,
  employees,
}: {
  initial: OpsSettingsRecord;
  employees: EmployeeRow[];
}) {
  const { settings, saving, message, error, save } = useOpsSettings(initial);
  const [assistant, setAssistant] = useState<DispatchAssistantSettings>(
    settings.dispatchAssistant
  );
  const [showTemplateForm, setShowTemplateForm] = useState(false);
  const [templateDraft, setTemplateDraft] = useState({ triggerKey: "", body: "" });
  const [mappingDraft, setMappingDraft] = useState({
    employeeId: "",
    integration: DISPATCH_INTEGRATION_OPTIONS[0],
    externalDriverId: "",
  });

  const persist = (snapshot: DispatchAssistantSettings, label: string) =>
    save({ dispatchAssistant: snapshot }, label).then((updated) => {
      if (updated) setAssistant(updated.dispatchAssistant);
    });

  function patch(patch: Partial<DispatchAssistantSettings>) {
    setAssistant({ ...assistant, ...patch });
  }

  function updatePlaybook(id: string, rowPatch: Partial<DispatchAssistantPlaybookEntry>) {
    setAssistant({
      ...assistant,
      playbook: assistant.playbook.map((row) =>
        row.id === id ? { ...row, ...rowPatch } : row
      ),
    });
  }

  function deletePlaybook(id: string) {
    const next = {
      ...assistant,
      playbook: assistant.playbook.filter((row) => row.id !== id),
    };
    setAssistant(next);
    void persist(next, "Playbook entry removed.");
  }

  function addPlaybookEntry() {
    const id = crypto.randomUUID();
    patch({
      playbook: [
        ...assistant.playbook,
        {
          id,
          title: "New issue",
          body: "",
          critical: false,
          active: true,
        },
      ],
    });
  }

  function addTemplate() {
    const triggerKey = templateDraft.triggerKey.trim();
    if (!triggerKey) return;
    const record: DispatchAssistantMessageTemplate = {
      id: crypto.randomUUID(),
      triggerKey,
      body: templateDraft.body,
      active: true,
    };
    const next = {
      ...assistant,
      messageTemplates: [...assistant.messageTemplates, record],
    };
    setAssistant(next);
    setTemplateDraft({ triggerKey: "", body: "" });
    setShowTemplateForm(false);
    void persist(next, "Template added.");
  }

  function removeTemplate(id: string) {
    const next = {
      ...assistant,
      messageTemplates: assistant.messageTemplates.filter((row) => row.id !== id),
    };
    setAssistant(next);
    void persist(next, "Template removed.");
  }

  function addMapping() {
    if (!mappingDraft.employeeId || !mappingDraft.externalDriverId.trim()) return;
    const next = {
      ...assistant,
      driverIdMappings: [
        ...assistant.driverIdMappings,
        {
          id: crypto.randomUUID(),
          employeeId: mappingDraft.employeeId,
          integration: mappingDraft.integration,
          externalDriverId: mappingDraft.externalDriverId.trim(),
        },
      ],
    };
    setAssistant(next);
    setMappingDraft({
      employeeId: "",
      integration: DISPATCH_INTEGRATION_OPTIONS[0],
      externalDriverId: "",
    });
    void persist(next, "Driver mapping added.");
  }

  function removeMapping(id: string) {
    const next = {
      ...assistant,
      driverIdMappings: assistant.driverIdMappings.filter((row) => row.id !== id),
    };
    setAssistant(next);
    void persist(next, "Mapping removed.");
  }

  return (
    <div className="space-y-6">
      <SettingsPageHeader
        title="Dispatch assistant"
        description="Driver chat, playbook answers, dispatch phone numbers, and integration messaging."
      />

      <SettingsCard title="AI assistant">
        <p className="mb-4 text-sm leading-relaxed text-muted-foreground">
          Off unless you turn it on. When off, no AI reads or answers driver messages (no AI
          replies, translation or weekly suggestions). Dispatch is paged automatically for
          messages that match safety keywords (crash, injury, threat, dog, severe weather,
          police) and for any photo; everything else is queued for a human dispatcher. Every AI
          use is logged.
        </p>
        <label className="flex cursor-pointer items-center gap-3">
          <input
            type="checkbox"
            checked={assistant.aiAssistantEnabled}
            onChange={(e) => patch({ aiAssistantEnabled: e.target.checked })}
          />
          <span className="text-sm font-medium text-navy">
            {assistant.aiAssistantEnabled ? "AI assistant is ON" : "AI assistant is OFF"}
          </span>
        </label>
        <div className="mt-4">
          <SettingsSaveRow
            saving={saving}
            message={message}
            error={error}
            label="Save"
            onSave={() => persist(assistant, "AI assistant setting saved.")}
          />
        </div>
      </SettingsCard>

      <SettingsCard
        title="Dispatch phone"
        description="The number drivers call from the mobile app. Each driver calls the station they are assigned to. A station with no number shows its drivers no call button."
      >
        <ul className="space-y-4">
          {settings.stations.map((station) => (
            <li key={station.id} className="flex flex-wrap items-end gap-3">
              <SettingsField
                label={`${station.code} — ${station.name}`}
                hint="E.164 format recommended"
              >
                <SettingsInput
                  placeholder="+1 312 555 0100"
                  value={assistant.dispatchPhoneByStationCode[station.code] ?? ""}
                  onChange={(e) =>
                    patch({
                      dispatchPhoneByStationCode: {
                        ...assistant.dispatchPhoneByStationCode,
                        [station.code]: e.target.value,
                      },
                    })
                  }
                />
              </SettingsField>
            </li>
          ))}
        </ul>
        <SettingsBlock className="mt-4">
          <SettingsSaveRow
            saving={saving}
            message={message}
            error={error}
            label="Save phone"
            onSave={() => persist(assistant, "Dispatch phones saved.")}
          />
        </SettingsBlock>
      </SettingsCard>

      <SettingsCard
        title="Chat history retention"
        description="Dispatch Assistant chats older than this are deleted automatically each night. Chats linked to an incident are kept as long as the incident. Allowed range: 30 days to 3 years (1095 days). Some states require accident records to be kept for up to 3 years."
      >
        <SettingsField label="Retention (days)">
          <SettingsInput
            type="number"
            min={30}
            max={1095}
            className="max-w-[140px]"
            value={assistant.chatRetentionDays}
            onChange={(e) =>
              patch({
                chatRetentionDays: Math.min(
                  1095,
                  Math.max(30, Number(e.target.value) || 365)
                ),
              })
            }
          />
        </SettingsField>
        <div className="mt-4">
          <SettingsSaveRow
            saving={saving}
            message={message}
            error={error}
            label="Save retention"
            onSave={() => persist(assistant, "Chat retention saved.")}
          />
        </div>
      </SettingsCard>

      <SettingsCard
        title="Playbook"
        description="What the assistant answers automatically. Critical entries escalate to dispatch immediately."
        footer={
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              className="rounded-lg border border-dashed border-border px-4 py-2 text-sm font-semibold text-navy hover:bg-muted/30"
              onClick={addPlaybookEntry}
            >
              + Add entry
            </button>
            <SettingsSaveRow
              saving={saving}
              message={message}
              error={error}
              label="Save playbook"
              onSave={() => persist(assistant, "Playbook saved.")}
            />
          </div>
        }
      >
        <ul className="space-y-4">
          {assistant.playbook.map((row) => (
            <li key={row.id} className="rounded-xl border border-border bg-muted/10 p-4">
              <SettingsInput
                className="mb-3 font-semibold"
                value={row.title}
                onChange={(e) => updatePlaybook(row.id, { title: e.target.value })}
              />
              <textarea
                rows={4}
                className={textareaClass()}
                value={row.body}
                onChange={(e) => updatePlaybook(row.id, { body: e.target.value })}
              />
              <SettingsBlock className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-4 text-sm">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={row.critical}
                      onChange={(e) =>
                        updatePlaybook(row.id, { critical: e.target.checked })
                      }
                    />
                    Critical
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={row.active}
                      onChange={(e) => updatePlaybook(row.id, { active: e.target.checked })}
                    />
                    Active
                  </label>
                </div>
                <button
                  type="button"
                  className="text-sm font-medium text-red-600 hover:underline"
                  onClick={() => deletePlaybook(row.id)}
                >
                  Delete
                </button>
              </SettingsBlock>
            </li>
          ))}
        </ul>
      </SettingsCard>

      <SettingsCard
        title="Automated message templates"
        description="Pre-written messages sent when an integration event fires (e.g. netradyne_violation_speeding). The trigger key must match what the integration sends."
        footer={
          !showTemplateForm ? (
            <button
              type="button"
              className="rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white"
              onClick={() => setShowTemplateForm(true)}
            >
              + Add template
            </button>
          ) : null
        }
      >
        {assistant.messageTemplates.length === 0 && !showTemplateForm ? (
          <p className="text-sm text-muted-foreground">
            No templates yet. Click + Add template to create one.
          </p>
        ) : null}
        <ul className="space-y-3">
          {assistant.messageTemplates.map((row) => (
            <li key={row.id} className="rounded-lg border border-border p-4">
              <p className="text-xs font-semibold uppercase text-muted-foreground">
                Trigger key
              </p>
              <p className="font-mono text-sm text-navy">{row.triggerKey}</p>
              <p className="mt-2 text-sm whitespace-pre-wrap text-navy">{row.body}</p>
              <button
                type="button"
                className="mt-2 text-sm text-red-600 hover:underline"
                onClick={() => removeTemplate(row.id)}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
        {showTemplateForm ? (
          <SettingsBlock className="mt-4 space-y-3 rounded-lg border border-border bg-muted/20 p-4">
            <SettingsField label="Trigger key">
              <SettingsInput
                placeholder="netradyne_violation_speeding"
                value={templateDraft.triggerKey}
                onChange={(e) =>
                  setTemplateDraft({ ...templateDraft, triggerKey: e.target.value })
                }
              />
            </SettingsField>
            <SettingsField label="Message">
              <textarea
                rows={4}
                className={textareaClass()}
                value={templateDraft.body}
                onChange={(e) =>
                  setTemplateDraft({ ...templateDraft, body: e.target.value })
                }
              />
            </SettingsField>
            <div className="flex gap-3">
              <button
                type="button"
                className="rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white"
                onClick={addTemplate}
              >
                Save template
              </button>
              <button
                type="button"
                className="text-sm font-medium text-orange hover:underline"
                onClick={() => setShowTemplateForm(false)}
              >
                Cancel
              </button>
            </div>
          </SettingsBlock>
        ) : null}
      </SettingsCard>

      <SettingsCard
        title="Integration driver IDs"
        description="Map each driver's external ID (e.g. their Netradyne driver ID) so automated safety events reach the right person."
      >
        <ul className="mb-4 space-y-2">
          {assistant.driverIdMappings.map((row) => {
            const name =
              employees.find((e) => e.id === row.employeeId)?.name ?? row.employeeId;
            return (
              <li
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-sm"
              >
                <span>
                  <span className="font-medium text-navy">{name}</span>
                  <span className="text-muted-foreground">
                    {" "}
                    · {row.integration} → {row.externalDriverId}
                  </span>
                </span>
                <button
                  type="button"
                  className="text-red-600 hover:underline"
                  onClick={() => removeMapping(row.id)}
                >
                  Remove
                </button>
              </li>
            );
          })}
        </ul>
        <SettingsBlock className="grid gap-3 md:grid-cols-3">
          <SettingsField label="Driver">
            <SettingsSelect
              value={mappingDraft.employeeId}
              onChange={(e) =>
                setMappingDraft({ ...mappingDraft, employeeId: e.target.value })
              }
            >
              <option value="">Select driver…</option>
              {employees.map((employee) => (
                <option key={employee.id} value={employee.id}>
                  {employee.name}
                </option>
              ))}
            </SettingsSelect>
          </SettingsField>
          <SettingsField label="Integration">
            <SettingsSelect
              value={mappingDraft.integration}
              onChange={(e) =>
                setMappingDraft({
                  ...mappingDraft,
                  integration: e.target.value as (typeof DISPATCH_INTEGRATION_OPTIONS)[number],
                })
              }
            >
              {DISPATCH_INTEGRATION_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </SettingsSelect>
          </SettingsField>
          <SettingsField label="External driver ID">
            <SettingsInput
              value={mappingDraft.externalDriverId}
              onChange={(e) =>
                setMappingDraft({ ...mappingDraft, externalDriverId: e.target.value })
              }
            />
          </SettingsField>
        </SettingsBlock>
        <button
          type="button"
          className="mt-4 rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white"
          onClick={addMapping}
        >
          + Add mapping
        </button>
      </SettingsCard>
    </div>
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