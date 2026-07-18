import { DASHBOARD_NAV, type NavItem } from "@/lib/auth/permissions";
import { parseNavOrder } from "@/lib/navigation/nav-order";

/** Routes admins can reorder in Settings (excludes system-admin-only). */
export function getConfigurableNavHrefs(): string[] {
  return DASHBOARD_NAV.filter((item) => item.href !== "/admin").map(
    (item) => item.href
  );
}

export type ConfigurableNavItem = Pick<NavItem, "label" | "href" | "icon">;

/** Admin-facing labels for the Settings reorder list. */
export function getConfigurableNavItems(
  order?: string[] | null
): ConfigurableNavItem[] {
  const labelOverrides: Record<string, string> = {
    "/dashboard/marketplace": "Open Shifts Board",
    "/dashboard/availability": "Team Availability",
  };

  const byHref = new Map(
    DASHBOARD_NAV.filter((item) => item.href !== "/admin").map((item) => [
      item.href,
      {
        label: labelOverrides[item.href] ?? item.label,
        href: item.href,
        icon: item.icon,
      } satisfies ConfigurableNavItem,
    ])
  );

  return parseNavOrder(order, getConfigurableNavHrefs())
    .map((href) => byHref.get(href))
    .filter((item): item is ConfigurableNavItem => Boolean(item));
}
