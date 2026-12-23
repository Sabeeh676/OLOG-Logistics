"use client";

import Link from "next/link";
import { CheckCircle2, Circle } from "lucide-react";
import { useOpsSettings } from "@/components/settings/hooks/use-ops-settings";
import {
  SettingsCard,
  SettingsPageHeader,
  SettingsSaveRow,
} from "@/components/settings/shell/settings-ui";
import type { OpsSettingsRecord } from "@/lib/ops-settings/types";
import { cn } from "@/lib/utils";

export type SetupStats = {
  stations: number;
  waves: number;
  roles: number;
  teamMembers: number;
  schedules: number;
  taskCategories: number;
  checklistItems: number;
};

function ChecklistRow({
  done,
  title,
  detail,
  action,
}: {
  done: boolean;
  title: string;
  detail: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
      <div className="flex gap-3">
        {done ? (
          <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600" />
        ) : (
          <Circle className="h-6 w-6 shrink-0 text-muted-foreground" />
        )}
        <div>
          <p className="font-semibold text-navy">{title}</p>
          <p className="mt-0.5 text-sm text-muted-foreground">{detail}</p>
        </div>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export function SetupSettingsPanel({
  initial,
  stats,
}: {
  initial: OpsSettingsRecord;
  stats: SetupStats;
}) {
  const { settings, saving, message, error, save } = useOpsSettings(initial);
  const reviewed = settings.setupReviewed;

  const items = [
    {
      done: stats.stations > 0,
      title: "Stations",
      detail: `${stats.stations} station${stats.stations === 1 ? "" : "s"} configured`,
      href: "/dashboard/settings/company?tab=stations",
    },
    {
      done: stats.waves > 0,
      title: "Waves",
      detail: `${stats.waves} wave${stats.waves === 1 ? "" : "s"} configured`,
      href: "/dashboard/settings/company?tab=waves",
    },
    {
      done: stats.roles > 0,
      title: "Roles",
      detail: `${stats.roles} roles available`,
      href: "/dashboard/settings/system?tab=security",
    },
    {
      done: stats.teamMembers > 0,
      title: "Team",
      detail: `${stats.teamMembers} team members loaded`,
      href: "/dashboard/hr",
    },
    {
      done: stats.schedules > 0,
      title: "Schedule",
      detail:
        stats.schedules > 0
          ? "At least one schedule has been created"
          : "Create a published schedule",
      href: "/dashboard/scheduling",
    },
    {
      done: stats.taskCategories > 0,
      title: "Task categories",
      detail: `${stats.taskCategories} task categories configured`,
      href: "/dashboard/settings/task-categories",
    },
    {
      done: stats.checklistItems > 0,
      title: "Driver checklist",
      detail: `${stats.checklistItems} checklist items active`,
      href: "/dashboard/settings/checklist",
    },
    {
      done: reviewed.performanceThresholds,
      title: "Performance thresholds",
      detail: "Review scorecard bands and Amazon import on Performance",
      action: (
        <div className="flex flex-wrap gap-2">
          <Link
            href="/dashboard/performance"
            className="rounded-lg border border-border px-3 py-1.5 text-sm font-medium text-navy hover:bg-muted/50"
          >
            Open Performance
          </Link>
          {!reviewed.performanceThresholds ? (
            <button
              type="button"
              className="rounded-lg bg-navy px-3 py-1.5 text-sm font-medium text-white"
              onClick={() =>
                save(
                  {
                    setupReviewed: {
                      ...reviewed,
                      performanceThresholds: true,
                    },
                  },
                  "Marked as reviewed."
                )
              }
            >
              Mark reviewed
            </button>
          ) : null}
        </div>
      ),
    },
    {
      done: reviewed.documentSettings,
      title: "Document settings",
      detail: "Review document templates for signing and onboarding paperwork",
      action: !reviewed.documentSettings ? (
        <button
          type="button"
          className="rounded-lg border border-border px-3 py-1.5 text-sm font-medium text-navy"
          onClick={() =>
            save(
              {
                setupReviewed: { ...reviewed, documentSettings: true },
              },
              "Marked as reviewed."
            )
          }
        >
          Mark reviewed
        </button>
      ) : (
        <Link
          href="/dashboard/documents"
          className="rounded-lg border border-border px-3 py-1.5 text-sm font-medium text-navy"
        >
          Documents
        </Link>
      ),
    },
  ];

  const completeCount = items.filter((i) => i.done).length;
  const percent = Math.round((completeCount / items.length) * 100);

  return (
    <div className="space-y-6">
      <SettingsPageHeader
        title="Owner setup checklist"
        description="Track company configuration and Amazon-backed data like DriveIQ Setup."
        action={
          <SettingsBlock className="rounded-full bg-violet-100 px-4 py-1.5 text-sm font-semibold text-violet-900">
            {percent}% ready
          </SettingsBlock>
        }
      />

      <SettingsCard>
        <div className="space-y-3">
          {items.map((item) => (
            <ChecklistRow
              key={item.title}
              done={item.done}
              title={item.title}
              detail={item.detail}
              action={
                item.action ??
                (item.href ? (
                  <Link
                    href={item.href}
                    className={cn(
                      "rounded-lg px-3 py-1.5 text-sm font-medium",
                      item.done
                        ? "text-orange hover:underline"
                        : "bg-navy text-white hover:bg-navy/90"
                    )}
                  >
                    {item.done ? "View" : "Set up"}
                  </Link>
                ) : undefined)
              }
            />
          ))}
        </div>
        {(message || error) && (
          <div className="mt-4">
            <SettingsSaveRow saving={saving} message={message} error={error} onSave={() => {}} label="" />
          </div>
        )}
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