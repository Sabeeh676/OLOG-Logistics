"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export type SettingsNavItem = {
  href: string;
  label: string;
  description?: string;
};

export const SETTINGS_NAV_ITEMS: SettingsNavItem[] = [
  { href: "/dashboard/settings/setup", label: "Setup", description: "Owner onboarding checklist" },
  { href: "/dashboard/settings/company", label: "Company", description: "Stations, Amazon, sync" },
  { href: "/dashboard/settings/task-categories", label: "Task categories", description: "Driver app categories" },
  { href: "/dashboard/settings/checklist", label: "Checklist", description: "Pre- and post-shift checks" },
  { href: "/dashboard/settings/incidents", label: "Incidents", description: "Driver incident rules" },
  { href: "/dashboard/settings/vans", label: "Vans", description: "Assignment and DVIC times" },
  { href: "/dashboard/settings/scheduling-rules", label: "Scheduling rules", description: "Rest, hours, overrides" },
  { href: "/dashboard/settings/dashboard", label: "Dashboard", description: "Rate card, financial tiles" },
  { href: "/dashboard/settings/performance", label: "Performance & coaching", description: "Dispatch coaching & rules" },
  {
    href: "/dashboard/settings/dispatch-assistant",
    label: "Dispatch assistant",
    description: "Playbook, phones, integrations",
  },
  {
    href: "/dashboard/settings/automated-posts",
    label: "Automated posts",
    description: "Voice, champions, birthdays",
  },
  {
    href: "/dashboard/settings/ai-assistant",
    label: "AI assistant",
    description: "Manager chat defaults",
  },
  { href: "/dashboard/settings/hr", label: "HR & staffing", description: "Time off, surge, labor" },
  { href: "/dashboard/settings/uniforms", label: "Uniforms", description: "Items, sizes, kits" },
  {
    href: "/dashboard/settings/messaging",
    label: "Messaging",
    description: "Who drivers can message",
  },
  {
    href: "/dashboard/settings/notifications",
    label: "Notifications",
    description: "Web, email, mobile, ack",
  },
  { href: "/dashboard/settings/system", label: "System & payroll", description: "Modules, locations, payroll" },
  {
    href: "/dashboard/settings/account-deletion",
    label: "Account deletion",
    description: "Mobile access removal",
  },
];

export function SettingsNav({ tenantName }: { tenantName?: string | null }) {
  const pathname = usePathname();

  return (
    <nav
      className="flex h-full min-h-0 flex-col rounded-xl border border-border bg-white shadow-sm"
      aria-label="Settings sections"
    >
      <div className="border-b border-border px-4 py-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Settings
        </p>
        {tenantName ? (
          <p className="mt-1 truncate text-sm font-medium text-navy">{tenantName}</p>
        ) : null}
      </div>
      <ul className="min-h-0 flex-1 overflow-y-auto p-2">
        {SETTINGS_NAV_ITEMS.map((item) => {
          const active =
            pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                className={cn(
                  "block rounded-lg px-3 py-2.5 transition-colors",
                  active
                    ? "bg-violet-100 text-navy"
                    : "text-muted-foreground hover:bg-muted/60 hover:text-navy"
                )}
              >
                <span className="text-sm font-medium">{item.label}</span>
                {item.description ? (
                  <span className="mt-0.5 block text-xs font-normal opacity-80">
                    {item.description}
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}