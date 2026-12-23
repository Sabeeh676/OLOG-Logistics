"use client";

import { useMemo, useState } from "react";
import { useOpsSettings } from "@/components/settings/hooks/use-ops-settings";
import {
  SettingsCard,
  SettingsField,
  SettingsInput,
  SettingsPageHeader,
  SettingsSaveRow,
  SettingsSelect,
} from "@/components/settings/shell/settings-ui";
import {
  AUTOMATED_POST_VOICE_MAX,
  CHAMPION_DAY_THEME_OPTIONS,
  DEFAULT_PAGE_OPTIONS,
  WEEKDAY_LABELS,
} from "@/lib/ops-settings/automated-posts-defaults";
import type {
  AutomatedPostsSettings,
  AutomatedPostTypeSchedule,
  OpsSettingsRecord,
} from "@/lib/ops-settings/types";
import { cn } from "@/lib/utils";

function timezoneLabel(timezone: string): string {
  if (timezone.includes("New_York")) return "Eastern";
  if (timezone.includes("Chicago")) return "Central";
  if (timezone.includes("Denver")) return "Mountain";
  if (timezone.includes("Los_Angeles")) return "Pacific";
  return timezone;
}

function textareaClass() {
  return cn(
    "w-full rounded-lg border border-border bg-white px-3 py-2 text-sm text-navy shadow-sm",
    "focus:border-orange focus:outline-none focus:ring-2 focus:ring-orange/20"
  );
}

function ScheduleFields({
  schedule,
  companyTimezone,
  onChange,
  showDraftOn,
  draftOnHint,
}: {
  schedule: AutomatedPostTypeSchedule;
  companyTimezone: string;
  onChange: (next: AutomatedPostTypeSchedule) => void;
  showDraftOn: boolean;
  draftOnHint?: string;
}) {
  return (
    <ScheduleFieldsGrid className="grid gap-4 md:grid-cols-3">
      {showDraftOn ? (
        <SettingsField label="Draft on" hint={draftOnHint}>
          <SettingsSelect
            value={String(schedule.draftOnWeekday)}
            onChange={(e) =>
              onChange({ ...schedule, draftOnWeekday: Number(e.target.value) })
            }
          >
            {WEEKDAY_LABELS.map((label, index) => (
              <option key={label} value={index}>
                {label}
              </option>
            ))}
          </SettingsSelect>
        </SettingsField>
      ) : null}
      <SettingsField
        label="Drafts appear at"
        hint={`Company time zone: ${timezoneLabel(companyTimezone)}`}
      >
        <SettingsInput
          type="time"
          value={schedule.draftsAppearAt}
          onChange={(e) => onChange({ ...schedule, draftsAppearAt: e.target.value })}
        />
      </SettingsField>
      <SettingsField label="Default page">
        <SettingsSelect
          value={schedule.defaultPage}
          onChange={(e) =>
            onChange({
              ...schedule,
              defaultPage: e.target.value as AutomatedPostTypeSchedule["defaultPage"],
            })
          }
        >
          {DEFAULT_PAGE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </SettingsSelect>
      </SettingsField>
    </ScheduleFieldsGrid>
  );
}

export function AutomatedPostsSettingsPanel({ initial }: { initial: OpsSettingsRecord }) {
  const { settings, saving, message, error, save } = useOpsSettings(initial);
  const [posts, setPosts] = useState<AutomatedPostsSettings>(settings.automatedPosts);

  const voiceLength = posts.voice.length;

  const persist = (snapshot: AutomatedPostsSettings, label: string) =>
    save({ automatedPosts: snapshot }, label).then((updated) => {
      if (updated) setPosts(updated.automatedPosts);
    });

  function patch(partial: Partial<AutomatedPostsSettings>) {
    setPosts({ ...posts, ...partial });
  }

  const stations = useMemo(() => settings.stations, [settings.stations]);

  return (
    <div className="space-y-6">
      <SettingsPageHeader
        title="Automated posts"
        description="Drafts are written for you each day. Nothing is posted until a person approves it."
      />

      <SettingsCard title="Voice" description="How the posts should sound. Applies to every type.">
        <textarea
          rows={3}
          maxLength={AUTOMATED_POST_VOICE_MAX}
          className={textareaClass()}
          value={posts.voice}
          onChange={(e) => patch({ voice: e.target.value.slice(0, AUTOMATED_POST_VOICE_MAX) })}
        />
        <p className="mt-1 text-xs text-muted-foreground">
          {voiceLength} / {AUTOMATED_POST_VOICE_MAX}
        </p>
        <div className="mt-4 flex justify-end">
          <SettingsSaveRow
            saving={saving}
            message={message}
            error={error}
            label="Save voice"
            onSave={() => persist(posts, "Voice saved.")}
          />
        </div>
      </SettingsCard>

      <SettingsCard title="Post types">
        <div className="space-y-8">
          <section>
            <label className="mb-4 flex cursor-pointer items-center gap-3">
              <input
                type="checkbox"
                checked={posts.birthdaysThisWeek.enabled}
                onChange={(e) =>
                  patch({
                    birthdaysThisWeek: {
                      ...posts.birthdaysThisWeek,
                      enabled: e.target.checked,
                    },
                  })
                }
              />
              <span className="text-sm font-semibold text-navy">Birthdays this week</span>
            </label>
            <ScheduleFields
              schedule={posts.birthdaysThisWeek}
              companyTimezone={settings.companyTimezone}
              showDraftOn
              draftOnHint="Covers the whole week, Sunday to Saturday."
              onChange={(birthdaysThisWeek) => patch({ birthdaysThisWeek })}
            />
            <div className="mt-4">
              <SettingsSaveRow
                saving={saving}
                message={message}
                error={error}
                label="Save"
                onSave={() => persist(posts, "Birthdays post settings saved.")}
              />
            </div>
          </section>

          <section className="border-t border-border pt-8">
            <label className="mb-4 flex cursor-pointer items-center gap-3">
              <input
                type="checkbox"
                checked={posts.dailyChampions.enabled}
                onChange={(e) =>
                  patch({
                    dailyChampions: {
                      ...posts.dailyChampions,
                      enabled: e.target.checked,
                    },
                  })
                }
              />
              <span className="text-sm font-semibold text-navy">Daily champions</span>
            </label>
            <ScheduleFields
              schedule={posts.dailyChampions}
              companyTimezone={settings.companyTimezone}
              showDraftOn={false}
              onChange={(base) =>
                patch({
                  dailyChampions: { ...posts.dailyChampions, ...base },
                })
              }
            />

            <p className="mt-6 text-sm font-semibold text-navy">Who we celebrate each day</p>
            <p className="mb-3 text-xs text-muted-foreground">
              Drivers are ranked on their average over the last four scorecard weeks.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {WEEKDAY_LABELS.map((label, index) => (
                <SettingsField key={label} label={label}>
                  <SettingsSelect
                    value={
                      posts.dailyChampions.championDayByWeekday[String(index)] ?? "no_post"
                    }
                    onChange={(e) =>
                      patch({
                        dailyChampions: {
                          ...posts.dailyChampions,
                          championDayByWeekday: {
                            ...posts.dailyChampions.championDayByWeekday,
                            [String(index)]: e.target
                              .value as AutomatedPostsSettings["dailyChampions"]["championDayByWeekday"][string],
                          },
                        },
                      })
                    }
                  >
                    {CHAMPION_DAY_THEME_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </SettingsSelect>
                </SettingsField>
              ))}
            </div>

            <div className="mt-4">
              <SettingsField
                label="Minimum days worked in the last 4 weeks"
                hint="Drivers with fewer days on route or sweeping are left out. A station where no driver reaches it gets no draft."
              >
                <SettingsInput
                  type="number"
                  min={0}
                  className="max-w-[120px]"
                  value={posts.dailyChampions.minDaysWorkedLast4Weeks}
                  onChange={(e) =>
                    patch({
                      dailyChampions: {
                        ...posts.dailyChampions,
                        minDaysWorkedLast4Weeks: Number(e.target.value) || 0,
                      },
                    })
                  }
                />
              </SettingsField>
            </div>

            <div className="mt-4">
              <SettingsSaveRow
                saving={saving}
                message={message}
                error={error}
                label="Save"
                onSave={() => persist(posts, "Daily champions settings saved.")}
              />
            </div>
          </section>
        </div>
      </SettingsCard>

      <SettingsCard title="Page for each station">
        <ul className="space-y-4">
          {stations.map((station) => (
            <li key={station.id}>
              <SettingsField label={`Page for ${station.name}`}>
                <SettingsSelect
                  value={posts.stationPageByStationCode[station.code] ?? "use_default"}
                  onChange={(e) =>
                    patch({
                      stationPageByStationCode: {
                        ...posts.stationPageByStationCode,
                        [station.code]: e.target.value as
                          | "use_default"
                          | AutomatedPostsSettings["birthdaysThisWeek"]["defaultPage"],
                      },
                    })
                  }
                >
                  <option value="use_default">Use the default page</option>
                  {DEFAULT_PAGE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </SettingsSelect>
              </SettingsField>
            </li>
          ))}
        </ul>
        <div className="mt-4">
          <SettingsSaveRow
            saving={saving}
            message={message}
            error={error}
            label="Save"
            onSave={() => persist(posts, "Station pages saved.")}
          />
        </div>
      </SettingsCard>
    </div>
  );
}

function ScheduleFieldsGrid({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return <div className={className}>{children}</div>;
}