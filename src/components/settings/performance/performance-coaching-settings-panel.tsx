"use client";

import { useCallback, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useOpsSettings } from "@/components/settings/hooks/use-ops-settings";
import {
  SettingsCard,
  SettingsField,
  SettingsInput,
  SettingsPageHeader,
  SettingsSaveRow,
  SettingsTabs,
} from "@/components/settings/shell/settings-ui";
import type {
  DispatchStatusRecord,
  DispatchStatusTagTone,
  OpsSettingsRecord,
  PerformanceCoachingSettings,
} from "@/lib/ops-settings/types";
import { AutoCoachingTab } from "@/components/settings/performance/auto-coaching-tab";
import { CoachingVideosTab } from "@/components/settings/performance/coaching-videos-tab";
import { PointsSystemTab } from "@/components/settings/performance/points-system-tab";
import { SeverityLevelsTab } from "@/components/settings/performance/severity-levels-tab";
import { cn } from "@/lib/utils";

const PERFORMANCE_TABS = [
  { id: "dispatch-coaching", label: "Dispatch coaching" },
  { id: "auto-coaching", label: "Auto coaching" },
  { id: "severity-levels", label: "Severity levels" },
  { id: "coaching-videos", label: "Coaching videos" },
  { id: "points-system", label: "Points system" },
] as const;

type PerformanceTabId = (typeof PERFORMANCE_TABS)[number]["id"];

type EmployeeRow = { id: string; name: string };

const TAG_TONE_CLASS: Record<DispatchStatusTagTone, string> = {
  green: "bg-emerald-100 text-emerald-800",
  amber: "bg-amber-100 text-amber-900",
  red: "bg-red-100 text-red-800",
  blue: "bg-sky-100 text-sky-800",
  teal: "bg-teal-100 text-teal-800",
};

function settingsTextareaClassName() {
  return cn(
    "w-full rounded-lg border border-border bg-white px-3 py-2 text-sm text-navy shadow-sm",
    "focus:border-orange focus:outline-none focus:ring-2 focus:ring-orange/20"
  );
}

function smsLengthHint(text: string) {
  const len = text.trim().length;
  return `${len} / 160 · Counts the opt-out line added to every text.`;
}

function formatReminderTimeForInput(value: string): string {
  if (/^\d{2}:\d{2}$/.test(value)) return value;
  return "22:00";
}

function formatReminderTimeForDisplay(value: string): string {
  const [hRaw, mRaw] = formatReminderTimeForInput(value).split(":");
  const h = Number(hRaw);
  const m = mRaw ?? "00";
  if (Number.isNaN(h)) return value;
  const period = h >= 12 ? "PM" : "AM";
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${m} ${period}`;
}

export function PerformanceCoachingSettingsPanel({
  initial,
  employees,
  textingConfigured,
}: {
  initial: OpsSettingsRecord;
  employees: EmployeeRow[];
  textingConfigured: boolean;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab") as PerformanceTabId | null;
  const { saving, message, error, save } = useOpsSettings(initial);
  const [tab, setTab] = useState<PerformanceTabId>(
    PERFORMANCE_TABS.some((t) => t.id === tabParam)
      ? (tabParam as PerformanceTabId)
      : "dispatch-coaching"
  );
  const [coaching, setCoaching] = useState<PerformanceCoachingSettings>(
    initial.performanceCoaching
  );
  const [expandedStatusIds, setExpandedStatusIds] = useState<Set<string>>(
    () => new Set()
  );

  const activeStatuses = useMemo(
    () => coaching.dispatchStatuses.filter((row) => !row.archived),
    [coaching.dispatchStatuses]
  );

  const changeTab = useCallback(
    (id: string) => {
      const next = id as PerformanceTabId;
      setTab(next);
      router.replace(`/dashboard/settings/performance?tab=${next}`, { scroll: false });
    },
    [router]
  );

  const persist = (successMessage: string, snapshot = coaching) =>
    save({ performanceCoaching: snapshot }, successMessage).then((updated) => {
      if (updated) setCoaching(updated.performanceCoaching);
    });

  function updateStatus(id: string, patch: Partial<DispatchStatusRecord>) {
    setCoaching({
      ...coaching,
      dispatchStatuses: coaching.dispatchStatuses.map((row) =>
        row.id === id ? { ...row, ...patch } : row
      ),
    });
  }

  function archiveStatus(id: string) {
    updateStatus(id, { archived: true });
  }

  function addStatus() {
    const id = crypto.randomUUID();
    setCoaching({
      ...coaching,
      dispatchStatuses: [
        ...coaching.dispatchStatuses,
        {
          id,
          label: "New status",
          tagLabel: "New status",
          tagTone: "blue",
          archived: false,
          isClassroom: false,
        },
      ],
    });
    setExpandedStatusIds((prev) => new Set(prev).add(id));
  }

  function togglePaperConsent(employeeId: string, paperConsent: boolean) {
    const next = {
      ...coaching,
      textConsentByEmployeeId: {
        ...coaching.textConsentByEmployeeId,
        [employeeId]: { paperConsent },
      },
    };
    setCoaching(next);
    void save({ performanceCoaching: next }, "Consent updated.").then((updated) => {
      if (updated) setCoaching(updated.performanceCoaching);
    });
  }

  return (
    <div className="space-y-6">
      <SettingsPageHeader
        title="Performance & coaching"
        description="Dispatch coaching, auto rules, severity, videos, and points — aligned with DriveIQ."
      />

      <SettingsTabs tabs={[...PERFORMANCE_TABS]} active={tab} onChange={changeTab} />

      {tab === "auto-coaching" ? (
        <AutoCoachingTab
          coaching={coaching}
          setCoaching={setCoaching}
          saving={saving}
          message={message}
          error={error}
          onSave={(next, successMessage) => {
            setCoaching(next);
            return persist(successMessage, next);
          }}
        />
      ) : tab === "coaching-videos" ? (
        <CoachingVideosTab
          coaching={coaching}
          setCoaching={setCoaching}
          saving={saving}
          message={message}
          error={error}
          onSave={(next, successMessage) => {
            setCoaching(next);
            return persist(successMessage, next);
          }}
        />
      ) : tab === "severity-levels" ? (
        <SeverityLevelsTab
          tenantId={initial.tenantId}
          coaching={coaching}
          setCoaching={setCoaching}
          saving={saving}
          message={message}
          error={error}
          onSave={(next, successMessage) => {
            setCoaching(next);
            return persist(successMessage, next);
          }}
        />
      ) : tab === "points-system" ? (
        <PointsSystemTab
          coaching={coaching}
          setCoaching={setCoaching}
          saving={saving}
          message={message}
          error={error}
          onSave={(next, successMessage) => {
            setCoaching(next);
            return persist(successMessage, next);
          }}
        />
      ) : tab === "dispatch-coaching" ? (
        <div className="space-y-6">
          <SettingsCard
            title="Dispatch statuses"
            description="The statuses, their reasons, and the coaching-letter email each one sends."
            footer={
              <SettingsSaveRow
                saving={saving}
                message={message}
                error={error}
                label="Save statuses"
                onSave={() => persist("Dispatch statuses saved.")}
              />
            }
          >
            <ul className="space-y-2">
              {activeStatuses.map((row) => {
                const expanded = expandedStatusIds.has(row.id);
                return (
                  <li
                    key={row.id}
                    className="rounded-lg border border-border bg-muted/10"
                  >
                    <div className="flex flex-wrap items-center gap-2 px-3 py-2">
                      <button
                        type="button"
                        aria-expanded={expanded}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-muted"
                        onClick={() =>
                          setExpandedStatusIds((prev) => {
                            const next = new Set(prev);
                            if (next.has(row.id)) next.delete(row.id);
                            else next.add(row.id);
                            return next;
                          })
                        }
                      >
                        {expanded ? "▾" : "▸"}
                      </button>
                      <SettingsInput
                        className="max-w-md flex-1"
                        value={row.label}
                        onChange={(e) =>
                          updateStatus(row.id, {
                            label: e.target.value,
                            tagLabel: e.target.value,
                          })
                        }
                      />
                      <span
                        className={cn(
                          "rounded-md px-2 py-1 text-xs font-medium",
                          TAG_TONE_CLASS[row.tagTone]
                        )}
                      >
                        {row.tagLabel}
                      </span>
                      <button
                        type="button"
                        className="text-sm text-red-600 hover:underline"
                        onClick={() => archiveStatus(row.id)}
                      >
                        archive
                      </button>
                    </div>
                    {row.isClassroom ? (
                      <p className="border-t border-border px-3 py-2 text-xs text-muted-foreground">
                        Used for classroom training revenue on the dashboard. You can rename it.
                      </p>
                    ) : null}
                    {expanded ? (
                      <div className="space-y-3 border-t border-border px-3 py-3">
                        <SettingsField label="Tag color">
                          <select
                            className={settingsTextareaClassName()}
                            value={row.tagTone}
                            onChange={(e) =>
                              updateStatus(row.id, {
                                tagTone: e.target.value as DispatchStatusTagTone,
                              })
                            }
                          >
                            <option value="green">Green</option>
                            <option value="amber">Amber</option>
                            <option value="red">Red</option>
                            <option value="blue">Blue</option>
                            <option value="teal">Teal</option>
                          </select>
                        </SettingsField>
                        <p className="text-xs text-muted-foreground">
                          Reasons and coaching-letter email templates for each status will match
                          Dispatch message settings in a follow-up.
                        </p>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
            <button
              type="button"
              className="mt-4 w-full rounded-lg border border-dashed border-border py-3 text-sm font-medium text-navy hover:bg-muted/30"
              onClick={addStatus}
            >
              + Add status
            </button>
          </SettingsCard>

          <SettingsCard
            title="Every email is CC'd to"
            description="One address per line."
            footer={
              <SettingsSaveRow
                saving={saving}
                message={message}
                error={error}
                label="Save CC emails"
                onSave={() => persist("CC emails saved.")}
              />
            }
          >
            <textarea
              rows={4}
              className={settingsTextareaClassName()}
              placeholder="manager@company.com"
              value={coaching.coachingEmailCc}
              onChange={(e) =>
                setCoaching({ ...coaching, coachingEmailCc: e.target.value })
              }
            />
          </SettingsCard>

          <SettingsCard
            title="Timecard rules"
            description="When an ADP punch is flagged on the Load Out timecard check."
            footer={
              <SettingsSaveRow
                saving={saving}
                message={message}
                error={error}
                label="Save timecard rules"
                onSave={() => persist("Timecard rules saved.")}
              />
            }
          >
            <div className="grid gap-4 md:grid-cols-2">
              <SettingsField
                label="Return grace (min)"
                hint="Clock-out more than this many minutes after the last stop counts as time theft."
              >
                <SettingsInput
                  type="number"
                  min={0}
                  value={coaching.timecardRules.returnGraceMinutes}
                  onChange={(e) =>
                    setCoaching({
                      ...coaching,
                      timecardRules: {
                        ...coaching.timecardRules,
                        returnGraceMinutes: Number(e.target.value),
                      },
                    })
                  }
                />
              </SettingsField>
              <SettingsField
                label="Clock-in early (min)"
                hint="Clock-in more than this many minutes before wave start is flagged."
              >
                <SettingsInput
                  type="number"
                  min={0}
                  value={coaching.timecardRules.clockInEarlyMinutes}
                  onChange={(e) =>
                    setCoaching({
                      ...coaching,
                      timecardRules: {
                        ...coaching.timecardRules,
                        clockInEarlyMinutes: Number(e.target.value),
                      },
                    })
                  }
                />
              </SettingsField>
              <SettingsField
                label="Clock-in late (min)"
                hint="Clock-in more than this many minutes after wave start is flagged."
              >
                <SettingsInput
                  type="number"
                  min={0}
                  value={coaching.timecardRules.clockInLateMinutes}
                  onChange={(e) =>
                    setCoaching({
                      ...coaching,
                      timecardRules: {
                        ...coaching.timecardRules,
                        clockInLateMinutes: Number(e.target.value),
                      },
                    })
                  }
                />
              </SettingsField>
              <SettingsField
                label="Clock-out late (min)"
                hint="Clock-out more than this many minutes after wave end is flagged."
              >
                <SettingsInput
                  type="number"
                  min={0}
                  value={coaching.timecardRules.clockOutLateMinutes}
                  onChange={(e) =>
                    setCoaching({
                      ...coaching,
                      timecardRules: {
                        ...coaching.timecardRules,
                        clockOutLateMinutes: Number(e.target.value),
                      },
                    })
                  }
                />
              </SettingsField>
              <div className="md:col-span-2">
                <label className="flex cursor-pointer items-start gap-3">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={coaching.timecardRules.mealChecksEnabled}
                    onChange={(e) =>
                      setCoaching({
                        ...coaching,
                        timecardRules: {
                          ...coaching.timecardRules,
                          mealChecksEnabled: e.target.checked,
                        },
                      })
                    }
                  />
                  <span>
                    <span className="block text-sm font-medium text-navy">Meal checks</span>
                    <span className="text-xs text-muted-foreground">
                      Flag days with no long enough break between punches.
                    </span>
                  </span>
                </label>
              </div>
              <SettingsField
                label="Meal required after (hours)"
                hint="A meal break is checked once a driver works longer than this."
              >
                <SettingsInput
                  type="number"
                  min={0}
                  step="0.5"
                  value={coaching.timecardRules.mealRequiredAfterHours}
                  onChange={(e) =>
                    setCoaching({
                      ...coaching,
                      timecardRules: {
                        ...coaching.timecardRules,
                        mealRequiredAfterHours: Number(e.target.value),
                      },
                    })
                  }
                />
              </SettingsField>
            </div>
          </SettingsCard>

          <SettingsCard
            title="Employee reminders"
            description="Remind drivers to clock out, and text them the next day if they forgot."
            footer={
              <SettingsSaveRow
                saving={saving}
                message={message}
                error={error}
                label="Save reminders"
                onSave={() => persist("Employee reminders saved.")}
              />
            }
          >
            <div className="space-y-6">
              <label className="flex items-start justify-between gap-4">
                <span>
                  <span className="block text-sm font-medium text-navy">
                    10 PM clock-out reminder
                  </span>
                  <span className="text-xs text-muted-foreground">
                    Send an in-app reminder to drivers who are still clocked in.
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={coaching.employeeReminders.clockOutReminderEnabled}
                  onChange={(e) =>
                    setCoaching({
                      ...coaching,
                      employeeReminders: {
                        ...coaching.employeeReminders,
                        clockOutReminderEnabled: e.target.checked,
                      },
                    })
                  }
                />
              </label>

              <SettingsField
                label="Reminder time"
                hint="Station time, between 6:00 PM and 11:55 PM."
              >
                <div className="flex flex-wrap items-center gap-3">
                  <SettingsInput
                    type="time"
                    className="max-w-[160px]"
                    value={formatReminderTimeForInput(
                      coaching.employeeReminders.reminderTime
                    )}
                    onChange={(e) =>
                      setCoaching({
                        ...coaching,
                        employeeReminders: {
                          ...coaching.employeeReminders,
                          reminderTime: e.target.value,
                        },
                      })
                    }
                  />
                  <span className="text-sm text-muted-foreground">
                    ({formatReminderTimeForDisplay(coaching.employeeReminders.reminderTime)})
                  </span>
                </div>
              </SettingsField>

              <label className="flex items-start justify-between gap-4">
                <span>
                  <span className="block text-sm font-medium text-navy">Next-day text</span>
                  <span className="text-xs text-muted-foreground">
                    Text drivers who forgot to clock out, the next morning. Needs texting set up
                    and the driver&apos;s consent.
                  </span>
                  {!textingConfigured ? (
                    <span className="mt-1 block text-xs text-muted-foreground">
                      Texting not set up yet
                    </span>
                  ) : null}
                </span>
                <input
                  type="checkbox"
                  checked={coaching.employeeReminders.nextDayTextEnabled}
                  onChange={(e) =>
                    setCoaching({
                      ...coaching,
                      employeeReminders: {
                        ...coaching.employeeReminders,
                        nextDayTextEnabled: e.target.checked,
                      },
                    })
                  }
                />
              </label>

              <p className="text-xs text-muted-foreground">
                Leave a box blank to use the default shown in it. You can use{" "}
                <code className="text-navy">{"{first_name}"}</code>,{" "}
                <code className="text-navy">{"{company}"}</code>,{" "}
                <code className="text-navy">{"{date}"}</code> and{" "}
                <code className="text-navy">{"{punch}"}</code>.
              </p>

              <SettingsField label="10 PM clock-out reminder English">
                <textarea
                  rows={2}
                  className={settingsTextareaClassName()}
                  value={coaching.employeeReminders.clockOutReminderEn}
                  onChange={(e) =>
                    setCoaching({
                      ...coaching,
                      employeeReminders: {
                        ...coaching.employeeReminders,
                        clockOutReminderEn: e.target.value,
                      },
                    })
                  }
                />
              </SettingsField>
              <SettingsField label="10 PM clock-out reminder Spanish">
                <textarea
                  rows={2}
                  className={settingsTextareaClassName()}
                  value={coaching.employeeReminders.clockOutReminderEs}
                  onChange={(e) =>
                    setCoaching({
                      ...coaching,
                      employeeReminders: {
                        ...coaching.employeeReminders,
                        clockOutReminderEs: e.target.value,
                      },
                    })
                  }
                />
              </SettingsField>
              <SettingsField label="Next-day text English">
                <textarea
                  rows={3}
                  className={settingsTextareaClassName()}
                  value={coaching.employeeReminders.nextDayTextEn}
                  onChange={(e) =>
                    setCoaching({
                      ...coaching,
                      employeeReminders: {
                        ...coaching.employeeReminders,
                        nextDayTextEn: e.target.value,
                      },
                    })
                  }
                />
                <p className="text-xs text-muted-foreground">
                  {smsLengthHint(coaching.employeeReminders.nextDayTextEn)}
                </p>
              </SettingsField>
              <SettingsField label="Next-day text Spanish">
                <textarea
                  rows={3}
                  className={settingsTextareaClassName()}
                  value={coaching.employeeReminders.nextDayTextEs}
                  onChange={(e) =>
                    setCoaching({
                      ...coaching,
                      employeeReminders: {
                        ...coaching.employeeReminders,
                        nextDayTextEs: e.target.value,
                      },
                    })
                  }
                />
                <p className="text-xs text-muted-foreground">
                  {smsLengthHint(coaching.employeeReminders.nextDayTextEs)}
                </p>
              </SettingsField>
              <SettingsField label="Missing punch message Spanish">
                <textarea
                  rows={3}
                  className={settingsTextareaClassName()}
                  value={coaching.employeeReminders.missingPunchEs}
                  onChange={(e) =>
                    setCoaching({
                      ...coaching,
                      employeeReminders: {
                        ...coaching.employeeReminders,
                        missingPunchEs: e.target.value,
                      },
                    })
                  }
                />
                <p className="text-xs text-muted-foreground">
                  English drivers get the Dispatch &quot;missing punch&quot; message template,
                  edited with the other Dispatch message templates.
                </p>
              </SettingsField>
            </div>
          </SettingsCard>

          <SettingsCard
            title="Text consent"
            description="A driver is texted only after agreeing, in the app or on paper."
          >
            <ul className="max-h-[420px] divide-y divide-border overflow-y-auto">
              {employees.map((employee) => {
                const consent = coaching.textConsentByEmployeeId[employee.id];
                const paper = Boolean(consent?.paperConsent);
                return (
                  <li
                    key={employee.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                  >
                    <span className="font-medium text-navy">{employee.name}</span>
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="text-muted-foreground">
                        Consent: {paper ? "paper" : "none"}
                      </span>
                      <label className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={paper}
                          onChange={(e) =>
                            togglePaperConsent(employee.id, e.target.checked)
                          }
                        />
                        <span>Consent given on paper</span>
                      </label>
                    </div>
                  </li>
                );
              })}
            </ul>
            {employees.length === 0 ? (
              <p className="text-sm text-muted-foreground">No drivers in this company yet.</p>
            ) : null}
          </SettingsCard>
        </div>
      ) : (
        <SettingsCard title={PERFORMANCE_TABS.find((t) => t.id === tab)?.label ?? "Coming soon"}>
          <p className="text-sm text-muted-foreground">
            Send the DriveIQ screenshots for this tab and we&apos;ll match the fields next — same
            as{" "}
            <button
              type="button"
              className="font-medium text-orange hover:underline"
              onClick={() => changeTab("dispatch-coaching")}
            >
              Dispatch coaching
            </button>
            .
          </p>
        </SettingsCard>
      )}
    </div>
  );
}