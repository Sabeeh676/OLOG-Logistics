"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AmazonPluginSync } from "@/components/compliance/amazon-plugin-sync";
import { useOpsSettings } from "@/components/settings/hooks/use-ops-settings";
import {
  SettingsAlert,
  SettingsCard,
  SettingsField,
  SettingsInput,
  SettingsPageHeader,
  SettingsSaveRow,
  SettingsSelect,
  SettingsTabs,
} from "@/components/settings/shell/settings-ui";
import { AMAZON_IMPORT_CATALOG } from "@/lib/ops-settings/amazon-import-catalog";
import { createDefaultEnabledSyncJobs } from "@/lib/ops-settings/plugin-sync-jobs";
import {
  DRIVEIQ_DAILY_SYNC_SHELL,
  DRIVEIQ_FEED_SPANS,
  DRIVEIQ_REPORT_TIMES,
} from "@/lib/ops-settings/driveiq-daily-sync-preset";
import type { AmazonRunLogRow } from "@/lib/ops-settings/run-log";
import type { OpsSettingsRecord } from "@/lib/ops-settings/types";
import { apiClient } from "@/lib/api/client";
import { cn } from "@/lib/utils";

const COMPANY_TABS = [
  { id: "stations", label: "Stations" },
  { id: "waves", label: "Waves" },
  { id: "roles", label: "Roles" },
  { id: "amazon", label: "Amazon" },
  { id: "daily-sync", label: "Daily sync" },
  { id: "run-log", label: "Run log" },
] as const;

type CompanyTabId = (typeof COMPANY_TABS)[number]["id"];

const TIMEZONES = [
  { value: "America/New_York", label: "Eastern" },
  { value: "America/Chicago", label: "Central" },
  { value: "America/Denver", label: "Mountain" },
  { value: "America/Los_Angeles", label: "Pacific" },
];

export function CompanySettingsPanel({ initial }: { initial: OpsSettingsRecord }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab") as CompanyTabId | null;
  const [tab, setTab] = useState<CompanyTabId>(
    COMPANY_TABS.some((t) => t.id === tabParam) ? (tabParam as CompanyTabId) : "stations"
  );

  const { settings, saving, message, error, save } = useOpsSettings(initial);
  const [stations, setStations] = useState(settings.stations);
  const [waves, setWaves] = useState(settings.waves);
  const [amazon, setAmazon] = useState(settings.amazon);
  const [dailySync, setDailySync] = useState(() => ({
    ...settings.dailySync,
    feedSpans: { ...DRIVEIQ_FEED_SPANS, ...settings.dailySync.feedSpans },
    reportTimes: settings.dailySync.reportTimes?.length
      ? settings.dailySync.reportTimes
      : [...DRIVEIQ_REPORT_TIMES],
    jobSchedules: {
      ...DRIVEIQ_DAILY_SYNC_SHELL.jobSchedules,
      ...settings.dailySync.jobSchedules,
    },
    enabledJobs: {
      ...createDefaultEnabledSyncJobs(),
      ...settings.dailySync.enabledJobs,
    },
  }));
  const [companyTimezone, setCompanyTimezone] = useState(settings.companyTimezone);
  const [runLog, setRunLog] = useState<AmazonRunLogRow[]>([]);
  const [runLogLoading, setRunLogLoading] = useState(false);

  const changeTab = useCallback(
    (id: string) => {
      const next = id as CompanyTabId;
      setTab(next);
      router.replace(`/dashboard/settings/company?tab=${next}`, { scroll: false });
    },
    [router]
  );

  const loadRunLog = useCallback(async () => {
    setRunLogLoading(true);
    try {
      const data = await apiClient<{ rows: AmazonRunLogRow[] }>(
        "/api/v1/amazon-imports/run-log?limit=50"
      );
      setRunLog(data.rows);
    } catch {
      setRunLog([]);
    } finally {
      setRunLogLoading(false);
    }
  }, []);

  useEffect(() => {
    if (tab === "run-log") {
      void loadRunLog();
    }
  }, [tab, loadRunLog]);

  return (
    <div className="space-y-6">
      <SettingsPageHeader
        title="Company"
        description="Stations, waves, Amazon connection, and import run history — same areas as DriveIQ Company settings."
      />

      <SettingsTabs tabs={[...COMPANY_TABS]} active={tab} onChange={changeTab} />

      {tab === "stations" && (
        <SettingsCard
          title="Stations"
          description="Manage your Amazon stations. Company time zone sets the operating day for stations using the default."
          footer={
            <SettingsSaveRow
              saving={saving}
              message={message}
              error={error}
              onSave={() =>
                save({ stations, companyTimezone }, "Stations saved.")
              }
            />
          }
        >
          <SettingsField label="Company default time zone">
            <SettingsSelect
              value={companyTimezone}
              onChange={(e) => setCompanyTimezone(e.target.value)}
            >
              {TIMEZONES.map((tz) => (
                <option key={tz.value} value={tz.value}>
                  {tz.label}
                </option>
              ))}
            </SettingsSelect>
          </SettingsField>

          <div className="mt-6 space-y-4">
            {stations.map((station) => (
              <div
                key={station.id}
                className="grid gap-3 rounded-lg border border-border p-4 md:grid-cols-3"
              >
                <SettingsField label="Station code">
                  <SettingsInput
                    value={station.code}
                    onChange={(e) =>
                      setStations(
                        stations.map((s) =>
                          s.id === station.id ? { ...s, code: e.target.value } : s
                        )
                      )
                    }
                  />
                </SettingsField>
                <SettingsField label="Location name">
                  <SettingsInput
                    value={station.name}
                    onChange={(e) =>
                      setStations(
                        stations.map((s) =>
                          s.id === station.id ? { ...s, name: e.target.value } : s
                        )
                      )
                    }
                  />
                </SettingsField>
                <SettingsField label="Time zone">
                  <SettingsSelect
                    value={station.timezone}
                    onChange={(e) =>
                      setStations(
                        stations.map((s) =>
                          s.id === station.id ? { ...s, timezone: e.target.value } : s
                        )
                      )
                    }
                  >
                    <option value="company_default">Use company default</option>
                    {TIMEZONES.map((tz) => (
                      <option key={tz.value} value={tz.value}>
                        {tz.label}
                      </option>
                    ))}
                  </SettingsSelect>
                </SettingsField>
              </div>
            ))}
          </div>
        </SettingsCard>
      )}

      {tab === "waves" && (
        <SettingsCard
          title="Waves"
          description="Dispatch waves and times — used for DVIC and end-of-day sync timing."
          footer={
            <SettingsSaveRow
              saving={saving}
              message={message}
              error={error}
              onSave={() => save({ waves }, "Waves saved.")}
            />
          }
        >
          <div className="space-y-4">
            {waves.map((wave) => (
              <div
                key={wave.id}
                className="grid gap-3 rounded-lg border border-border p-4 md:grid-cols-4"
              >
                <SettingsField label="Label">
                  <SettingsInput
                    value={wave.label}
                    onChange={(e) =>
                      setWaves(
                        waves.map((w) =>
                          w.id === wave.id ? { ...w, label: e.target.value } : w
                        )
                      )
                    }
                  />
                </SettingsField>
                <SettingsField label="Time in (24h HH:mm)">
                  <SettingsInput
                    value={wave.timeIn}
                    onChange={(e) =>
                      setWaves(
                        waves.map((w) =>
                          w.id === wave.id ? { ...w, timeIn: e.target.value } : w
                        )
                      )
                    }
                  />
                </SettingsField>
                <SettingsField label="Time out (24h HH:mm)">
                  <SettingsInput
                    value={wave.timeOut}
                    onChange={(e) =>
                      setWaves(
                        waves.map((w) =>
                          w.id === wave.id ? { ...w, timeOut: e.target.value } : w
                        )
                      )
                    }
                  />
                </SettingsField>
                <SettingsField label="Station">
                  <SettingsSelect
                    value={wave.stationCode}
                    onChange={(e) =>
                      setWaves(
                        waves.map((w) =>
                          w.id === wave.id ? { ...w, stationCode: e.target.value } : w
                        )
                      )
                    }
                  >
                    {stations.map((s) => (
                      <option key={s.id} value={s.code}>
                        {s.code} — {s.name}
                      </option>
                    ))}
                  </SettingsSelect>
                </SettingsField>
              </div>
            ))}
          </div>
        </SettingsCard>
      )}

      {tab === "roles" && (
        <SettingsCard title="Roles">
          <p className="text-sm text-muted-foreground">
            Employee roles and the &quot;Amazon syncs&quot; permission are managed under{" "}
            <a href="/dashboard/settings/system?tab=security" className="font-medium text-orange">
              System & payroll → Security profiles
            </a>
            . Dispatchers, managers, and fleet roles can be allowed to run the Chrome importer.
          </p>
        </SettingsCard>
      )}

      {tab === "amazon" && (
        <div className="space-y-4">
          <SettingsCard
            title="Amazon Logistics connection"
            description="The importer uses these to read performance data. They are normally filled the first time you sync."
            footer={
              <SettingsSaveRow
                saving={saving}
                message={message}
                error={error}
                onSave={() => save({ amazon }, "Amazon settings saved.")}
              />
            }
          >
            {!amazon.confirmed && amazon.companyId ? (
              <SettingsAlert variant="warn">
                Not confirmed — the importer learned this account on its own. Check it is yours,
                then confirm below.
              </SettingsAlert>
            ) : null}
            <div className="mt-4 space-y-4">
              <SettingsField label="Amazon company ID">
                <SettingsInput
                  value={amazon.companyId}
                  onChange={(e) => setAmazon({ ...amazon, companyId: e.target.value })}
                />
              </SettingsField>
              <SettingsField
                label="Paste an Amazon performance link"
                hint="Open any dashboard under Performance on logistics.amazon.com and copy the address bar."
              >
                <SettingsInput
                  value={amazon.performanceUrl}
                  onChange={(e) => setAmazon({ ...amazon, performanceUrl: e.target.value })}
                />
              </SettingsField>
              <SettingsField
                label="DSP code"
                hint="Your DSP short code at Amazon (e.g. OLLG). Leave blank and the importer can infer it."
              >
                <SettingsInput
                  value={amazon.dspCode}
                  onChange={(e) => setAmazon({ ...amazon, dspCode: e.target.value })}
                />
              </SettingsField>
              <label className="flex gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={amazon.confirmed}
                  onChange={(e) => setAmazon({ ...amazon, confirmed: e.target.checked })}
                />
                I confirm this Amazon company is ours
              </label>
            </div>
          </SettingsCard>
          <AmazonPluginSync
            title="Run Amazon import"
            hint="Use the OLOG Chrome plugin while signed into logistics.amazon.com."
          />
        </div>
      )}

      {tab === "daily-sync" && (
        <div className="space-y-4">
          <SettingsCard
            title="Daily sync"
            description="The Chrome plugin reads these rules on sign-in. Turn imports off per job; scheduled sync only runs enabled jobs."
            footer={
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <button
                  type="button"
                  className="text-sm font-medium text-orange hover:underline"
                  onClick={() =>
                    setDailySync({
                      ...dailySync,
                      ...DRIVEIQ_DAILY_SYNC_SHELL,
                      enabledJobs: createDefaultEnabledSyncJobs(),
                    })
                  }
                >
                  Apply DriveIQ WNY2 preset (from your screenshots)
                </button>
                <SettingsSaveRow
                  saving={saving}
                  message={message}
                  error={error}
                  onSave={() => save({ dailySync }, "Daily sync saved.")}
                />
              </div>
            }
          >
            <label className="flex gap-2 text-sm">
              <input
                type="checkbox"
                checked={dailySync.enabled}
                onChange={(e) => setDailySync({ ...dailySync, enabled: e.target.checked })}
              />
              Daily sync on — when off, every sync stays manual
            </label>
            <fieldset className="mt-4 space-y-2">
              <legend className="text-sm font-medium text-navy">Start the day&apos;s syncs</legend>
              <label className="flex gap-2 text-sm">
                <input
                  type="radio"
                  name="startMode"
                  checked={dailySync.startMode === "first_sync"}
                  onChange={() => setDailySync({ ...dailySync, startMode: "first_sync" })}
                />
                When anyone does the first sync
              </label>
              <label className="flex flex-wrap items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="startMode"
                  checked={dailySync.startMode === "auto_manager"}
                  onChange={() => setDailySync({ ...dailySync, startMode: "auto_manager" })}
                />
                Automatically when a manager laptop is open, not before
                <SettingsInput
                  className="w-28"
                  type="time"
                  value={dailySync.notBeforeTime}
                  onChange={(e) =>
                    setDailySync({ ...dailySync, notBeforeTime: e.target.value })
                  }
                />
              </label>
            </fieldset>
          </SettingsCard>

          <SettingsCard
            title="Amazon data feeds windows"
            description="Matches DriveIQ Capacity plan / Weekly roster / Daily safety / Fleet payment reach."
          >
            <div className="grid gap-3 sm:grid-cols-2">
              {(
                [
                  ["capacity_plan", "Capacity plan (weeks ahead)", 4],
                  ["weekly_roster", "Weekly roster (weeks back)", 4],
                  ["safety_da_daily", "Daily safety (days back)", 7],
                  ["fleet_payment", "Fleet payment (weeks back)", 5],
                ] as const
              ).map(([key, label, fallback]) => (
                <label key={key} className="block text-sm">
                  <span className="text-navy">{label}</span>
                  <SettingsInput
                    className="mt-1 w-24"
                    type="number"
                    min={1}
                    max={key === "capacity_plan" ? 28 : key === "fleet_payment" ? 12 : key === "weekly_roster" ? 8 : 7}
                    value={dailySync.feedSpans?.[key] ?? fallback}
                    onChange={(e) => {
                      const n = Number(e.target.value);
                      setDailySync({
                        ...dailySync,
                        feedSpans: {
                          ...dailySync.feedSpans,
                          [key]: Number.isFinite(n) ? n : fallback,
                        },
                      });
                    }}
                  />
                </label>
              ))}
            </div>
          </SettingsCard>

          <SettingsCard
            title="Amazon reports schedule"
            description="Station local time for the reports bundle (DriveIQ: 1:30 PM)."
          >
            <label className="flex flex-wrap items-center gap-2 text-sm">
              Run at
              <SettingsInput
                className="w-32"
                type="time"
                value={
                  (dailySync.reportTimes?.[0] ?? "13:30").length === 5
                    ? dailySync.reportTimes![0]
                    : "13:30"
                }
                onChange={(e) =>
                  setDailySync({
                    ...dailySync,
                    reportTimes: [e.target.value || "13:30"],
                  })
                }
              />
              each day when Daily sync is on and a manager laptop is open.
            </label>
          </SettingsCard>

          {AMAZON_IMPORT_CATALOG.map((group) => (
            <SettingsCard key={group.id} title={group.title}>
              <ul className="divide-y divide-border">
                {group.items.map((item) => {
                  const enabled = dailySync.enabledJobs?.[item.id] !== false;
                  return (
                    <li
                      key={item.id}
                      className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between"
                    >
                      <label className="flex min-w-0 flex-1 cursor-pointer gap-3">
                        <input
                          type="checkbox"
                          className="mt-0.5"
                          checked={enabled}
                          onChange={(e) =>
                            setDailySync({
                              ...dailySync,
                              enabledJobs: {
                                ...dailySync.enabledJobs,
                                [item.id]: e.target.checked,
                              },
                            })
                          }
                        />
                        <span>
                          <span className="text-sm font-medium text-navy">{item.label}</span>
                          {item.description ? (
                            <span className="mt-0.5 block text-xs text-muted-foreground">
                              {item.description}
                            </span>
                          ) : null}
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </SettingsCard>
          ))}
        </div>
      )}

      {tab === "run-log" && (
        <SettingsCard
          title="Recent checks"
          description="Newest Amazon import activity for this company (same idea as DriveIQ run log)."
          footer={
            <button
              type="button"
              onClick={() => void loadRunLog()}
              className="text-sm font-medium text-orange hover:underline"
            >
              Refresh
            </button>
          }
        >
          {runLogLoading ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : runLog.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No imports yet. Run a sync from the Amazon tab.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs uppercase text-muted-foreground">
                    <th className="pb-2 pr-4 font-medium">When</th>
                    <th className="pb-2 pr-4 font-medium">Import</th>
                    <th className="pb-2 pr-4 font-medium">Station</th>
                    <th className="pb-2 pr-4 font-medium">Amazon account</th>
                    <th className="pb-2 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {runLog.map((row) => (
                    <tr key={row.id} className="border-b border-border/60">
                      <td className="py-2.5 pr-4 whitespace-nowrap text-navy">{row.whenLabel}</td>
                      <td className="py-2.5 pr-4 font-medium text-navy">{row.importName}</td>
                      <td className="py-2.5 pr-4 text-muted-foreground">{row.station ?? "—"}</td>
                      <td className="py-2.5 pr-4 text-muted-foreground">
                        {row.amazonAccount ?? "—"}
                      </td>
                      <td className="py-2.5">
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-xs font-medium",
                            row.status === "ok" && "bg-emerald-100 text-emerald-800",
                            row.status === "warn" && "bg-amber-100 text-amber-900",
                            row.status === "error" && "bg-red-100 text-red-800"
                          )}
                        >
                          {row.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SettingsCard>
      )}
    </div>
  );
}