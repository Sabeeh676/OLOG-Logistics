"use client";

import { useCallback, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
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
import { DRIVER_ROLE_OPTIONS } from "@/lib/ops-settings/hr-defaults";
import type { HrStaffingSettings, OpsSettingsRecord } from "@/lib/ops-settings/types";
import { cn } from "@/lib/utils";

const HR_TABS = [
  { id: "time-off", label: "Time off" },
  { id: "open-shifts", label: "Open shifts & VTO" },
  { id: "staffing-surge", label: "Staffing & surge" },
  { id: "route-types", label: "Route types" },
  { id: "meal-breaks", label: "Meal breaks" },
  { id: "labor-pay", label: "Labor & pay" },
] as const;

type HrTabId = (typeof HR_TABS)[number]["id"];

type EmployeeNameRow = { id: string; name: string };

export function HrStaffingSettingsPanel({
  initial,
  employees,
}: {
  initial: OpsSettingsRecord;
  employees: EmployeeNameRow[];
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab") as HrTabId | null;
  const { settings, saving, message, error, save } = useOpsSettings(initial);
  const [tab, setTab] = useState<HrTabId>(
    HR_TABS.some((t) => t.id === tabParam) ? (tabParam as HrTabId) : "time-off"
  );
  const changeTab = useCallback(
    (id: string) => {
      const next = id as HrTabId;
      setTab(next);
      router.replace(`/dashboard/settings/hr?tab=${next}`, { scroll: false });
    },
    [router]
  );
  const [hr, setHr] = useState<HrStaffingSettings>(settings.hrStaffing);
  const stationLabel = settings.stations[0]?.name ?? "This station";

  const saveAll = (successMessage = "HR & staffing saved.") =>
    save({ hrStaffing: hr }, successMessage).then((updated) => {
      if (updated) setHr(updated.hrStaffing);
    });

  const routeTypeRoles = useMemo(() => [...DRIVER_ROLE_OPTIONS, "Any driver"] as const, []);

  return (
    <div className="space-y-6">
      <SettingsPageHeader
        title="HR & staffing"
        description="Time off, staffing forecast, route-type roles, meal rules, and labor defaults — aligned with DriveIQ."
      />

      <SettingsTabs tabs={[...HR_TABS]} active={tab} onChange={changeTab} />

      {tab === "time-off" && (
        <div className="flex flex-col gap-4">
          <SettingsCard title={`This station — ${stationLabel}`}>
            <SettingsField
              label="Max requests per day"
              hint="Pending or approved time off and shift drops. Blank = company default (no limit)."
            >
              <div className="flex flex-wrap items-center gap-2">
                <SettingsInput
                  className="max-w-[140px]"
                  placeholder="No limit"
                  value={hr.timeOff.maxRequestsPerDay ?? ""}
                  onChange={(e) =>
                    setHr({
                      ...hr,
                      timeOff: {
                        ...hr.timeOff,
                        maxRequestsPerDay: e.target.value.trim()
                          ? Number(e.target.value)
                          : null,
                      },
                    })
                  }
                />
                <span className="text-sm text-muted-foreground">per day</span>
              </div>
            </SettingsField>
          </SettingsCard>

          <SettingsCard
            title="Request email template"
            description="Email managers receive when a driver requests time off."
          >
            <div className="space-y-4">
              <SettingsField label="Subject">
                <SettingsInput
                  value={hr.timeOff.requestEmailSubject}
                  onChange={(e) =>
                    setHr({
                      ...hr,
                      timeOff: { ...hr.timeOff, requestEmailSubject: e.target.value },
                    })
                  }
                />
              </SettingsField>
              <SettingsField label="Body">
                <textarea
                  className="min-h-[100px] w-full rounded-lg border border-border px-3 py-2 text-sm"
                  value={hr.timeOff.requestEmailBody}
                  onChange={(e) =>
                    setHr({
                      ...hr,
                      timeOff: { ...hr.timeOff, requestEmailBody: e.target.value },
                    })
                  }
                />
              </SettingsField>
            </div>
          </SettingsCard>

          <SettingsCard
            title="Blackout periods"
            description="Drivers can't request these dates. Managers can still add time off."
          >
            {hr.timeOff.blackoutPeriods.length === 0 ? (
              <p className="text-sm text-muted-foreground">No blackout periods yet.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {hr.timeOff.blackoutPeriods.map((row) => (
                  <li key={row.id} className="flex justify-between rounded border border-border p-2">
                    <span>
                      {row.name} ({row.from} → {row.to})
                    </span>
                    <button
                      type="button"
                      className="text-red-600"
                      onClick={() =>
                        setHr({
                          ...hr,
                          timeOff: {
                            ...hr.timeOff,
                            blackoutPeriods: hr.timeOff.blackoutPeriods.filter(
                              (b) => b.id !== row.id
                            ),
                          },
                        })
                      }
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </SettingsCard>

          <SettingsCard title="Time-off reasons">
            <p className="mb-4 text-sm text-muted-foreground">
              Built-in reasons can be renamed or hidden, not deleted.
            </p>
            <ul className="divide-y divide-border">
              {hr.timeOff.reasons.map((reason) => (
                <li key={reason.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div>
                    <span className="font-medium text-navy">{reason.name}</span>
                    {reason.builtIn ? (
                      <span className="ml-2 rounded bg-muted px-1.5 text-xs">BUILT-IN</span>
                    ) : null}
                    <p className="text-xs text-muted-foreground">
                      {reason.code} · order {reason.order}
                      {reason.hidden ? " · hidden" : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="text-sm text-navy underline"
                    onClick={() =>
                      setHr({
                        ...hr,
                        timeOff: {
                          ...hr.timeOff,
                          reasons: hr.timeOff.reasons.map((r) =>
                            r.id === reason.id ? { ...r, hidden: !r.hidden } : r
                          ),
                        },
                      })
                    }
                  >
                    {reason.hidden ? "Show" : "Hide"}
                  </button>
                </li>
              ))}
            </ul>
          </SettingsCard>

          <SettingsSaveRow saving={saving} message={message} error={error} onSave={() => saveAll()} />
        </div>
      )}

      {tab === "open-shifts" && (
        <div className="space-y-4">
          <SettingsCard title="Open shifts">
            <label className="flex gap-2 text-sm">
              <input
                type="checkbox"
                checked={hr.openShiftsVto.openShiftsCompanyEnabled}
                onChange={(e) =>
                  setHr({
                    ...hr,
                    openShiftsVto: {
                      ...hr.openShiftsVto,
                      openShiftsCompanyEnabled: e.target.checked,
                    },
                  })
                }
              />
              Turn on open shifts for all stations
            </label>
            <p className="mt-2 text-sm text-muted-foreground">
              {hr.openShiftsVto.openShiftsCompanyEnabled
                ? "On — drivers can see and take open shifts where enabled."
                : "Off — approved drops remove the shift; drivers can't take open shifts."}
            </p>
          </SettingsCard>

          <SettingsCard title="Voluntary time off (VTO)">
            <label className="flex gap-2 text-sm">
              <input
                type="checkbox"
                checked={hr.openShiftsVto.vtoCompanyEnabled}
                onChange={(e) =>
                  setHr({
                    ...hr,
                    openShiftsVto: {
                      ...hr.openShiftsVto,
                      vtoCompanyEnabled: e.target.checked,
                    },
                  })
                }
              />
              Let managers offer VTO at all stations
            </label>
            <fieldset className="mt-4 space-y-2">
              <legend className="text-sm font-medium text-navy">How drivers get VTO</legend>
              <label className="flex gap-2 text-sm">
                <input
                  type="radio"
                  checked={!hr.openShiftsVto.vtoFirstComeFirstServed}
                  onChange={() =>
                    setHr({
                      ...hr,
                      openShiftsVto: { ...hr.openShiftsVto, vtoFirstComeFirstServed: false },
                    })
                  }
                />
                A manager approves each request (default)
              </label>
              <label className="flex gap-2 text-sm">
                <input
                  type="radio"
                  checked={hr.openShiftsVto.vtoFirstComeFirstServed}
                  onChange={() =>
                    setHr({
                      ...hr,
                      openShiftsVto: { ...hr.openShiftsVto, vtoFirstComeFirstServed: true },
                    })
                  }
                />
                First come, first served — no approval
              </label>
            </fieldset>
          </SettingsCard>

          <SettingsCard title="This station">
            <div className="grid gap-4 md:grid-cols-2">
              <SettingsField label="Open shifts at this station">
                <SettingsSelect
                  value={hr.openShiftsVto.stationOpenShifts}
                  onChange={(e) =>
                    setHr({
                      ...hr,
                      openShiftsVto: {
                        ...hr.openShiftsVto,
                        stationOpenShifts: e.target.value as HrStaffingSettings["openShiftsVto"]["stationOpenShifts"],
                      },
                    })
                  }
                >
                  <option value="follow">Follow the company</option>
                  <option value="on">On at this station</option>
                  <option value="off">Off at this station</option>
                </SettingsSelect>
              </SettingsField>
              <SettingsField label="VTO at this station">
                <SettingsSelect
                  value={hr.openShiftsVto.stationVto}
                  onChange={(e) =>
                    setHr({
                      ...hr,
                      openShiftsVto: {
                        ...hr.openShiftsVto,
                        stationVto: e.target.value as HrStaffingSettings["openShiftsVto"]["stationVto"],
                      },
                    })
                  }
                >
                  <option value="follow">Follow the company</option>
                  <option value="on">On at this station</option>
                  <option value="off">Off at this station</option>
                </SettingsSelect>
              </SettingsField>
            </div>
          </SettingsCard>

          <SettingsSaveRow saving={saving} message={message} error={error} onSave={() => saveAll()} />
        </div>
      )}

      {tab === "staffing-surge" && (
        <div className="space-y-4">
          <SettingsCard title="Staffing inputs">
            <div className="grid gap-4 md:grid-cols-2">
              <SettingsField label="Call-offs / day">
                <SettingsInput
                  type="number"
                  value={hr.staffingSurge.callOffsPerDay}
                  onChange={(e) =>
                    setHr({
                      ...hr,
                      staffingSurge: {
                        ...hr.staffingSurge,
                        callOffsPerDay: Number(e.target.value) || 0,
                      },
                    })
                  }
                />
              </SettingsField>
              <SettingsField label="Down rate override (%)" hint="Blank uses calculated rate.">
                <SettingsInput
                  placeholder="Use calculated"
                  value={hr.staffingSurge.downRateOverridePercent ?? ""}
                  onChange={(e) =>
                    setHr({
                      ...hr,
                      staffingSurge: {
                        ...hr.staffingSurge,
                        downRateOverridePercent: e.target.value.trim()
                          ? Number(e.target.value)
                          : null,
                      },
                    })
                  }
                />
              </SettingsField>
              <SettingsField label="Keep rentals if needed again within (weeks)">
                <SettingsInput
                  type="number"
                  value={hr.staffingSurge.rentalKeepWeeks}
                  onChange={(e) =>
                    setHr({
                      ...hr,
                      staffingSurge: {
                        ...hr.staffingSurge,
                        rentalKeepWeeks: Number(e.target.value) || 0,
                      },
                    })
                  }
                />
              </SettingsField>
              <SettingsField label="Rental cost per van per week ($)">
                <SettingsInput
                  placeholder="Optional"
                  value={hr.staffingSurge.rentalCostPerVanPerWeek ?? ""}
                  onChange={(e) =>
                    setHr({
                      ...hr,
                      staffingSurge: {
                        ...hr.staffingSurge,
                        rentalCostPerVanPerWeek: e.target.value.trim()
                          ? Number(e.target.value)
                          : null,
                      },
                    })
                  }
                />
              </SettingsField>
            </div>
          </SettingsCard>

          <SettingsCard
            title="Surge / peak dates"
            description="High-volume windows for staffing forecast only — use Time off blackouts to block requests."
          >
            {hr.staffingSurge.surgeWindows.length === 0 ? (
              <p className="text-sm text-muted-foreground">No surge windows yet.</p>
            ) : null}
            <SettingsAlert variant="warn">
              These dates adjust the staffing forecast. They do not block driver time-off requests.
            </SettingsAlert>
          </SettingsCard>

          <SettingsSaveRow saving={saving} message={message} error={error} onSave={() => saveAll()} />
        </div>
      )}

      {tab === "route-types" && (
        <SettingsCard
          title="Route types"
          description="Which roles can run each Amazon route type. Empty selection = any role that drives routes."
        >
          <ul className="space-y-4">
            {hr.routeTypes.map((routeType) => (
              <li key={routeType.id} className="border-b border-border pb-4">
                <p className="font-medium text-navy">{routeType.name}</p>
                <p className="text-xs text-muted-foreground">
                  Seen in {routeType.source === "route_targets" ? "Route targets" : "Dispatch"}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {routeTypeRoles.map((role) => {
                    const anyDriver = routeType.allowedRoles.length === 0;
                    const active =
                      role === "Any driver"
                        ? anyDriver
                        : routeType.allowedRoles.includes(role);
                    return (
                      <button
                        key={role}
                        type="button"
                        className={cn(
                          "rounded-full border px-3 py-1 text-xs font-medium",
                          active
                            ? "border-emerald-600 bg-emerald-50 text-emerald-800"
                            : "border-border text-muted-foreground"
                        )}
                        onClick={() => {
                          if (role === "Any driver") {
                            setHr({
                              ...hr,
                              routeTypes: hr.routeTypes.map((rt) =>
                                rt.id === routeType.id ? { ...rt, allowedRoles: [] } : rt
                              ),
                            });
                            return;
                          }
                          setHr({
                            ...hr,
                            routeTypes: hr.routeTypes.map((rt) => {
                              if (rt.id !== routeType.id) return rt;
                              const has = rt.allowedRoles.includes(role);
                              const next = has
                                ? rt.allowedRoles.filter((r) => r !== role)
                                : [...rt.allowedRoles.filter((r) => r !== "Any driver"), role];
                              return { ...rt, allowedRoles: next };
                            }),
                          });
                        }}
                      >
                        {role}
                      </button>
                    );
                  })}
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-sm text-muted-foreground">
            Helpers: each &quot;with Helper&quot; route needs a helper role (Company → Roles).
          </p>
          <div className="mt-4">
            <SettingsSaveRow
              saving={saving}
              message={message}
              error={error}
              label="Save changes"
              onSave={() => saveAll("Route types saved.")}
            />
          </div>
        </SettingsCard>
      )}

      {tab === "meal-breaks" && (
        <SettingsCard
          title="Meal breaks"
          description="How Load Out and compliance judge each driver's break. Changes apply on the next meal import."
        >
          <SettingsField label="Station">
            <SettingsSelect
              value={hr.mealBreaks.stationCode}
              onChange={(e) =>
                setHr({
                  ...hr,
                  mealBreaks: { ...hr.mealBreaks, stationCode: e.target.value },
                })
              }
            >
              {settings.stations.map((s) => (
                <option key={s.id} value={s.code}>
                  {s.name}
                </option>
              ))}
            </SettingsSelect>
          </SettingsField>
          <SettingsField
            label="Required meal break (minutes)"
            hint="Green at or above; amber within 10 minutes under; red below that."
          >
            <SettingsInput
              type="number"
              value={hr.mealBreaks.requiredMinutes}
              onChange={(e) =>
                setHr({
                  ...hr,
                  mealBreaks: {
                    ...hr.mealBreaks,
                    requiredMinutes: Number(e.target.value) || 30,
                  },
                })
              }
            />
          </SettingsField>
          <SettingsField label="Meal window (station time)">
            <div className="flex flex-wrap items-center gap-2">
              <SettingsInput
                type="time"
                value={hr.mealBreaks.windowStart}
                onChange={(e) =>
                  setHr({
                    ...hr,
                    mealBreaks: { ...hr.mealBreaks, windowStart: e.target.value },
                  })
                }
              />
              <span>to</span>
              <SettingsInput
                type="time"
                value={hr.mealBreaks.windowEnd}
                onChange={(e) =>
                  setHr({
                    ...hr,
                    mealBreaks: { ...hr.mealBreaks, windowEnd: e.target.value },
                  })
                }
              />
            </div>
          </SettingsField>
          <div className="mt-4">
            <SettingsSaveRow saving={saving} message={message} error={error} onSave={() => saveAll()} />
          </div>
        </SettingsCard>
      )}

      {tab === "labor-pay" && (
        <div className="space-y-4">
          <SettingsAlert>
            Hourly wages resolve per driver, then per role. Overtime and burden resolve per station,
            then company. Visible to owners and company-wide managers only.
          </SettingsAlert>

          <SettingsCard title="Company defaults (policy & burden)">
            <div className="grid gap-4 md:grid-cols-2">
              {(
                [
                  ["otMultiplier", "OT multiplier", hr.laborPay.company.otMultiplier],
                  ["otThresholdHoursPerWeek", "OT threshold (hours/week)", hr.laborPay.company.otThresholdHoursPerWeek],
                  ["amberWarnFraction", "Amber-warn fraction (0–1)", hr.laborPay.company.amberWarnFraction],
                  ["payrollTaxRatePercent", "Payroll-tax rate (% of wages)", hr.laborPay.company.payrollTaxRatePercent],
                  ["workersCompRatePercent", "Workers'-comp rate (% of wages)", hr.laborPay.company.workersCompRatePercent],
                  ["unemploymentRatePercent", "Unemployment insurance rate (%)", hr.laborPay.company.unemploymentRatePercent],
                  ["unpaidBreakMinutesPerShift", "Unpaid break (minutes/shift)", hr.laborPay.company.unpaidBreakMinutesPerShift],
                ] as const
              ).map(([key, label, value]) => (
                <SettingsField key={key} label={label}>
                  <SettingsInput
                    type="number"
                    step={key === "otMultiplier" || key === "amberWarnFraction" ? 0.1 : 1}
                    value={value}
                    onChange={(e) =>
                      setHr({
                        ...hr,
                        laborPay: {
                          ...hr.laborPay,
                          company: {
                            ...hr.laborPay.company,
                            [key]: Number(e.target.value),
                          },
                        },
                      })
                    }
                  />
                </SettingsField>
              ))}
            </div>
          </SettingsCard>

          <SettingsCard title="Role wages">
            <SettingsField label="Changes apply from">
              <SettingsInput
                type="date"
                value={hr.laborPay.wagesEffectiveFrom}
                onChange={(e) =>
                  setHr({
                    ...hr,
                    laborPay: { ...hr.laborPay, wagesEffectiveFrom: e.target.value },
                  })
                }
              />
            </SettingsField>
            <div className="mt-4 space-y-2">
              {Object.keys(hr.laborPay.roleWages).map((role) => (
                <div key={role} className="flex flex-wrap items-center gap-3 text-sm">
                  <span className="w-36 font-medium text-navy">{role}</span>
                  <SettingsInput
                    className="max-w-[120px]"
                    placeholder="no wage"
                    value={hr.laborPay.roleWages[role] ?? ""}
                    onChange={(e) =>
                      setHr({
                        ...hr,
                        laborPay: {
                          ...hr.laborPay,
                          roleWages: {
                            ...hr.laborPay.roleWages,
                            [role]: e.target.value.trim() ? Number(e.target.value) : null,
                          },
                        },
                      })
                    }
                  />
                </div>
              ))}
            </div>
          </SettingsCard>

          <SettingsCard title="Per-driver wages">
            <p className="mb-3 text-sm text-muted-foreground">
              Set hourly rates per driver (first 12 shown; full editor on HR page later).
            </p>
            <ul className="max-h-64 space-y-2 overflow-y-auto text-sm">
              {employees.slice(0, 12).map((emp) => (
                <li key={emp.id} className="flex justify-between border-b border-border/60 py-1">
                  <span>{emp.name}</span>
                  <span className="text-muted-foreground">no rate set</span>
                </li>
              ))}
            </ul>
          </SettingsCard>

          <SettingsCard title="Annual salaries">
            <SettingsField label="Salary applies from">
              <SettingsInput
                type="date"
                value={hr.laborPay.salaryEffectiveFrom}
                onChange={(e) =>
                  setHr({
                    ...hr,
                    laborPay: { ...hr.laborPay, salaryEffectiveFrom: e.target.value },
                  })
                }
              />
            </SettingsField>
            <p className="mt-2 text-sm text-muted-foreground">
              Management cost on the dashboard is each person&apos;s daily share of annual salary.
            </p>
          </SettingsCard>

          <SettingsSaveRow
            saving={saving}
            message={message}
            error={error}
            label="Save company defaults"
            onSave={() => saveAll("Labor & pay saved.")}
          />
        </div>
      )}
    </div>
  );
}