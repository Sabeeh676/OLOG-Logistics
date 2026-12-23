"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { useOpsSettings } from "@/components/settings/hooks/use-ops-settings";
import {
  SettingsCard,
  SettingsField,
  SettingsInput,
  SettingsPageHeader,
  SettingsSaveRow,
  SettingsSelect,
  SettingsTabs,
} from "@/components/settings/shell/settings-ui";
import { apiClient } from "@/lib/api/client";
import type {
  DashboardOtherCostKind,
  DashboardOtherCostRecord,
  DashboardSettings,
  DashboardStationConfig,
  OpsSettingsRecord,
} from "@/lib/ops-settings/types";
import { cn } from "@/lib/utils";

export type DashboardTileUser = {
  userId: string;
  name: string;
  roleLabel: string;
  stationLabel: string;
  isOwner: boolean;
  needsWageAccess: boolean;
};

type TabId = "station" | "financial";

type CostDraft = {
  label: string;
  amount: string;
  kind: DashboardOtherCostKind;
  appliesTo: string;
  starts: string;
  ends: string;
};

const EMPTY_COST_DRAFT: CostDraft = {
  label: "",
  amount: "",
  kind: "monthly",
  appliesTo: "all",
  starts: "",
  ends: "",
};

function stationConfig(
  dashboard: DashboardSettings,
  code: string
): DashboardStationConfig {
  return (
    dashboard.stations[code] ?? {
      brandedBonusEnabled: false,
      rateCardNote: null,
      rateCardConfirmed: false,
      rateCardFileName: null,
      rateCardStoragePath: null,
    }
  );
}

export function DashboardSettingsPanel({
  initial,
  tileUsers,
  employeesWithoutPayRate,
}: {
  initial: OpsSettingsRecord;
  tileUsers: DashboardTileUser[];
  employeesWithoutPayRate: number;
}) {
  const { settings, saving, message, error, save } = useOpsSettings(initial);
  const [tab, setTab] = useState<TabId>("station");
  const [dashboard, setDashboard] = useState<DashboardSettings>(settings.dashboard);
  const [showCostForm, setShowCostForm] = useState(false);
  const [costDraft, setCostDraft] = useState<CostDraft>(EMPTY_COST_DRAFT);
  const [rateUploading, setRateUploading] = useState(false);
  const [rateUploadError, setRateUploadError] = useState("");
  const pdfInputRef = useRef<HTMLInputElement>(null);

  const stationCode =
    dashboard.selectedStationCode || settings.stations[0]?.code || "WNY2";
  const station = useMemo(
    () => stationConfig(dashboard, stationCode),
    [dashboard, stationCode]
  );
  const stationName =
    settings.stations.find((s) => s.code === stationCode)?.name ?? stationCode;

  const hasRateCard = Boolean(
    station.rateCardConfirmed || station.rateCardStoragePath
  );
  const rateCardPendingConfirm =
    Boolean(station.rateCardStoragePath) && !station.rateCardConfirmed;

  const visibleCosts = dashboard.otherCosts.filter(
    (cost) =>
      cost.active &&
      (cost.appliesTo === "all" || cost.appliesTo === stationCode)
  );

  function updateStation(patch: Partial<DashboardStationConfig>) {
    setDashboard({
      ...dashboard,
      stations: {
        ...dashboard.stations,
        [stationCode]: { ...station, ...patch },
      },
    });
  }

  function persist(next: DashboardSettings, label = "Dashboard settings saved.") {
    return save({ dashboard: next }, label).then((updated) => {
      if (updated) setDashboard(updated.dashboard);
    });
  }

  function toggleTile(userId: string, enabled: boolean) {
    setDashboard({
      ...dashboard,
      financialTilesByUserId: {
        ...dashboard.financialTilesByUserId,
        [userId]: enabled,
      },
    });
  }

  async function handleRateCardFile(file: File) {
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      setRateUploadError("Please choose a PDF file.");
      return;
    }
    setRateUploading(true);
    setRateUploadError("");
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("Could not read file."));
        reader.readAsDataURL(file);
      });

      await apiClient<{
        station: DashboardStationConfig;
      }>("/api/v1/dashboard/rate-card", {
        method: "POST",
        body: JSON.stringify({
          stationCode,
          fileName: file.name,
          contentBase64: dataUrl,
        }),
      });

      const refreshed = await apiClient<OpsSettingsRecord>("/api/v1/ops-settings");
      setDashboard(refreshed.dashboard);
    } catch (err) {
      setRateUploadError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setRateUploading(false);
      if (pdfInputRef.current) pdfInputRef.current.value = "";
    }
  }

  function saveOtherCost() {
    const label = costDraft.label.trim();
    if (!label) return;

    const record: DashboardOtherCostRecord = {
      id: crypto.randomUUID(),
      label,
      amount: costDraft.amount.trim() ? Number(costDraft.amount) : null,
      kind: costDraft.kind,
      appliesTo: costDraft.appliesTo,
      starts: costDraft.starts,
      ends: costDraft.ends.trim() || null,
      active: true,
    };

    const next = {
      ...dashboard,
      otherCosts: [...dashboard.otherCosts, record],
    };
    setDashboard(next);
    setShowCostForm(false);
    setCostDraft(EMPTY_COST_DRAFT);
    void persist(next, "Cost saved.");
  }

  return (
    <div className="space-y-6">
      <SettingsPageHeader
        title="Dashboard"
        description="Station revenue inputs and who can see financial tiles on the main dashboard."
      />

      <SettingsTabs
        active={tab}
        onChange={(id) => setTab(id as TabId)}
        tabs={[
          { id: "station", label: "Station & costs" },
          { id: "financial", label: "Financial tiles" },
        ]}
      />

      {tab === "station" ? (
        <div className="space-y-4">
          <SettingsField label="Station">
            <SettingsSelect
              value={stationCode}
              onChange={(e) =>
                setDashboard({ ...dashboard, selectedStationCode: e.target.value })
              }
            >
              {settings.stations.map((s) => (
                <option key={s.id} value={s.code}>
                  {s.name}
                </option>
              ))}
            </SettingsSelect>
          </SettingsField>

          <SettingsCard
            title="Rate card"
            description="Amazon's rate card for this station. Upload the PDF, check every value, then confirm."
          >
            <input
              ref={pdfInputRef}
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleRateCardFile(file);
              }}
            />
            {!hasRateCard ? (
              <p className="text-sm text-muted-foreground">No rate card yet.</p>
            ) : station.rateCardConfirmed ? (
              <p className="text-sm text-emerald-700">
                Rate card confirmed for {stationName}.
                {station.rateCardFileName ? ` (${station.rateCardFileName})` : ""}
              </p>
            ) : (
              <p className="text-sm text-amber-800">
                PDF uploaded — review values, then confirm.
                {station.rateCardFileName ? ` (${station.rateCardFileName})` : ""}
              </p>
            )}
            {station.rateCardStoragePath ? (
              <a
                href={`/api/v1/dashboard/rate-card/file?station=${encodeURIComponent(stationCode)}`}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-block text-sm font-medium text-orange hover:underline"
              >
                View uploaded PDF
              </a>
            ) : null}
            <div className="mt-3 flex flex-wrap gap-3">
              <button
                type="button"
                disabled={rateUploading}
                className="rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                onClick={() => pdfInputRef.current?.click()}
              >
                {rateUploading ? "Uploading…" : "Upload a rate card"}
              </button>
              <button
                type="button"
                className="text-sm font-medium text-orange hover:underline"
                onClick={() =>
                  updateStation({
                    rateCardConfirmed: true,
                    rateCardNote: "Entered by hand",
                  })
                }
              >
                No PDF? Enter the rates by hand
              </button>
              {rateCardPendingConfirm ? (
                <button
                  type="button"
                  className="rounded-lg border border-emerald-600 px-4 py-2 text-sm font-semibold text-emerald-800"
                  onClick={() => {
                    const next = {
                      ...dashboard,
                      stations: {
                        ...dashboard.stations,
                        [stationCode]: {
                          ...station,
                          rateCardConfirmed: true,
                        },
                      },
                    };
                    setDashboard(next);
                    void persist(next, "Rate card confirmed.");
                  }}
                >
                  Confirm rate card
                </button>
              ) : null}
            </div>
            {rateUploadError ? (
              <p className="mt-2 text-sm text-red-600">{rateUploadError}</p>
            ) : null}
          </SettingsCard>

          <SettingsCard
            title="Van rates"
            description="Match each kind of van at this station to a monthly rate on the current rate card. Revenue comes from this."
          >
            <p className="text-sm text-muted-foreground">
              {hasRateCard
                ? "Map van classes to rate-card lines (editor coming next)."
                : "Upload a rate card first."}
            </p>
          </SettingsCard>

          <SettingsCard
            title="Branded station"
            description="Turn on when this station earns the branded bonus per package."
          >
            <label className="flex cursor-pointer items-center gap-3">
              <input
                type="checkbox"
                checked={station.brandedBonusEnabled}
                onChange={(e) => updateStation({ brandedBonusEnabled: e.target.checked })}
              />
              <span className="text-sm text-navy">Branded bonus enabled</span>
            </label>
          </SettingsCard>

          <SettingsCard
            title="Other costs"
            description="Costs that are not pay or van rates, counted in the Cost tile."
          >
            {!showCostForm && visibleCosts.length === 0 ? (
              <p className="text-sm text-muted-foreground">No other costs yet.</p>
            ) : null}

            {visibleCosts.length > 0 ? (
              <ul className="mb-4 space-y-2 text-sm">
                {visibleCosts.map((cost) => (
                  <li
                    key={cost.id}
                    className="flex flex-wrap items-center justify-between gap-2 border-b border-border py-2"
                  >
                    <span>
                      <span className="font-medium text-navy">{cost.label}</span>
                      {cost.amount != null ? ` — $${cost.amount}` : ""}{" "}
                      <span className="text-muted-foreground">({cost.kind})</span>
                    </span>
                    <button
                      type="button"
                      className="text-red-600"
                      onClick={() => {
                        const next = {
                          ...dashboard,
                          otherCosts: dashboard.otherCosts.filter((c) => c.id !== cost.id),
                        };
                        setDashboard(next);
                        void persist(next);
                      }}
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}

            {showCostForm ? (
              <div className="rounded-lg border border-border bg-muted/20 p-4">
                <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                  Other costs
                </h3>
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <SettingsField label="Label">
                    <SettingsInput
                      value={costDraft.label}
                      onChange={(e) =>
                        setCostDraft({ ...costDraft, label: e.target.value })
                      }
                    />
                  </SettingsField>
                  <SettingsField label="Amount">
                    <SettingsInput
                      type="number"
                      min={0}
                      step="0.01"
                      value={costDraft.amount}
                      onChange={(e) =>
                        setCostDraft({ ...costDraft, amount: e.target.value })
                      }
                    />
                  </SettingsField>
                  <SettingsField label="Kind">
                    <SettingsSelect
                      value={costDraft.kind}
                      onChange={(e) =>
                        setCostDraft({
                          ...costDraft,
                          kind: e.target.value as DashboardOtherCostKind,
                        })
                      }
                    >
                      <option value="monthly">Monthly</option>
                      <option value="weekly">Weekly</option>
                      <option value="one_time">One-time</option>
                    </SettingsSelect>
                  </SettingsField>
                  <SettingsField label="Applies to">
                    <SettingsSelect
                      value={costDraft.appliesTo}
                      onChange={(e) =>
                        setCostDraft({ ...costDraft, appliesTo: e.target.value })
                      }
                    >
                      <option value="all">All stations</option>
                      {settings.stations.map((s) => (
                        <option key={s.id} value={s.code}>
                          {s.name}
                        </option>
                      ))}
                    </SettingsSelect>
                  </SettingsField>
                  <SettingsField label="Starts">
                    <SettingsInput
                      type="date"
                      value={costDraft.starts}
                      onChange={(e) =>
                        setCostDraft({ ...costDraft, starts: e.target.value })
                      }
                    />
                  </SettingsField>
                  <SettingsField label="Ends (optional)">
                    <SettingsInput
                      type="date"
                      value={costDraft.ends}
                      onChange={(e) =>
                        setCostDraft({ ...costDraft, ends: e.target.value })
                      }
                    />
                  </SettingsField>
                </div>
                <div className="mt-4 flex flex-wrap gap-3">
                  <button
                    type="button"
                    className="rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white"
                    onClick={saveOtherCost}
                  >
                    Save cost
                  </button>
                  <button
                    type="button"
                    className="text-sm font-medium text-orange hover:underline"
                    onClick={() => {
                      setShowCostForm(false);
                      setCostDraft(EMPTY_COST_DRAFT);
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                className="mt-2 rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white"
                onClick={() => setShowCostForm(true)}
              >
                Add a cost
              </button>
            )}
          </SettingsCard>

          <SettingsCard title="Where cost comes from">
            <p className="text-sm text-muted-foreground">
              Planned pay: board hours × each person&apos;s pay rate or salary.
            </p>
            {employeesWithoutPayRate > 0 ? (
              <p className="mt-2 text-sm text-red-600">
                {employeesWithoutPayRate} people have no pay rate.{" "}
                <Link href="/dashboard/settings/hr?tab=labor-pay" className="underline">
                  Set pay rates
                </Link>
              </p>
            ) : (
              <p className="mt-2 text-sm text-emerald-700">Everyone has a pay rate or salary.</p>
            )}
            <ul className="mt-4 space-y-1 text-sm text-muted-foreground">
              <li>Uzio — Not connected for pay.</li>
              <li>ADP — Not connected for pay.</li>
            </ul>
          </SettingsCard>

          <SettingsSaveRow
            saving={saving}
            message={message}
            error={error}
            onSave={() => persist(dashboard)}
          />
        </div>
      ) : (
        <SettingsCard
          title="Financial tiles"
          description="Revenue, cost and gross profit on the dashboard. Visible to owners and to the people you switch on below."
        >
          <p className="mb-4 text-sm font-medium text-navy">Who can see the tiles</p>
          <ul className="divide-y divide-border">
            {tileUsers.map((user) => {
              const enabled =
                user.isOwner || Boolean(dashboard.financialTilesByUserId[user.userId]);
              const disabled = user.isOwner || user.needsWageAccess;
              return (
                <li
                  key={user.userId}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div>
                    <p className="font-medium text-navy">
                      {user.name}{" "}
                      <span className="font-normal text-muted-foreground">
                        ({user.roleLabel} · {user.stationLabel})
                      </span>
                    </p>
                    {user.isOwner ? (
                      <p className="text-xs text-muted-foreground">Owner · always on</p>
                    ) : user.needsWageAccess ? (
                      <p className="text-xs text-amber-700">Needs wage access first</p>
                    ) : null}
                  </div>
                  <label className={cn("flex items-center gap-2", disabled && "opacity-60")}>
                    <input
                      type="checkbox"
                      checked={enabled}
                      disabled={disabled}
                      onChange={(e) => toggleTile(user.userId, e.target.checked)}
                    />
                    <span className="text-sm">On</span>
                  </label>
                </li>
              );
            })}
          </ul>
          <div className="mt-4">
            <SettingsSaveRow
              saving={saving}
              message={message}
              error={error}
              onSave={() => persist(dashboard, "Financial tile access saved.")}
            />
          </div>
        </SettingsCard>
      )}
    </div>
  );
}